"""Lyzr Studio explanations for the advice API. Caller resolves current prices first."""
import asyncio
import hashlib
import json
import os
import re
import uuid

import httpx
from async_lru import alru_cache

CHAT_URL = "https://agent-prod.studio.lyzr.ai/v3/inference/chat/"
SCREEN_TIMEOUT = 8
INFERENCE_TIMEOUT = 90
_pending: set[asyncio.Task] = set()
FIELDS = ("why", "uncertainty", "check")
UNSAFE = re.compile(r"[\d₹$€£<>@{}#\x00-\x1f]|https?://|\b(guarantee\w*|press|dial|rupees?|percent|"
                    r"definitely|payment|paid|accepted|confirmed|will (rise|increase|fall))\b", re.I)

WORDING = ("Each of why, uncertainty and check: one plain sentence under 130 characters. No digits, currency, links or promises. "
           "Do not use the words paid, payment, accepted, confirmed, guarantee, definitely, percent or rupees.")
NO_HOLD = " Do not mention holding, waiting, delaying, storing or storage in any form."


class InvalidExplanation(ValueError):
    """Studio returned unusable or conflicting text."""


def configured() -> bool:
    return all(os.getenv(key, "").strip() for key in ("LYZR_AGENT_ID", "LYZR_USER_ID", "LYZR_API_KEY"))


def _validate(envelope, recommendation: str) -> str:
    data = envelope.get("response", envelope) if isinstance(envelope, dict) else None
    if isinstance(data, str):
        data = json.loads(data)
    if not isinstance(data, dict) or set(data) != set(FIELDS):
        raise InvalidExplanation
    parts = []
    for key in FIELDS:
        value = data[key]
        if not isinstance(value, str) or not 1 <= len(value.strip()) <= 150 or UNSAFE.search(value):
            raise InvalidExplanation
        parts.append(value.strip())
    text = " ".join(parts)
    if recommendation != "HOLD" and re.search(r"\b(hold|wait|store|storage|delay)\w*\b", text, re.I):
        raise InvalidExplanation
    if recommendation == "SELL_HERE" and re.search(r"\bsell(?:ing)? (?:at )?(?:a |the )?nearby", text, re.I):
        raise InvalidExplanation
    if recommendation == "SELL_AT" and re.search(r"\bsell(?:ing)? (?:here|locally|at the local)", text, re.I):
        raise InvalidExplanation
    return text


async def explain(advice: dict) -> str:
    # Only send categorical evidence. Prices, locations and identifiers stay local.
    facts = {key: advice[key] for key in ("crop", "recommendation", "confidence", "basis", "reason_codes", "data_days")}
    facts["options"] = [option["kind"] for option in advice["options"]]
    costs = ["transport", "handling"]
    if "HOLD" in facts["options"]:
        costs.extend(["storage", "interest", "shrinkage"])
    facts["costs_considered"] = costs
    # Say up front what _validate rejects, or most replies are thrown away (e.g. "storage may reduce quality" on a sell).
    facts["wording_rules"] = WORDING + ("" if advice["recommendation"] == "HOLD" else NO_HOLD)
    snapshot = hashlib.sha256(json.dumps(advice, sort_keys=True, default=str).encode()).hexdigest()
    # Let a slow Studio response populate the cache after the screen falls back.
    task = asyncio.create_task(_request(os.environ["LYZR_AGENT_ID"].strip(), json.dumps(facts), snapshot))
    _pending.add(task)
    task.add_done_callback(_finished)
    async with asyncio.timeout(SCREEN_TIMEOUT):
        return await asyncio.shield(task)


def _finished(task: asyncio.Task) -> None:
    _pending.discard(task)
    if not task.cancelled():
        task.exception()  # Retrieve late errors even if the original request has returned.


# Single worker. Coalesce identical in-flight requests and cache only validated successes.
@alru_cache(maxsize=256, ttl=900)
async def _request(agent_id: str, message: str, snapshot: str) -> str:
    payload = {
        "agent_id": agent_id,
        "user_id": os.environ["LYZR_USER_ID"].strip(),
        "session_id": f"{agent_id}-{uuid.uuid4().hex}",
        "message": message,
    }
    async with asyncio.timeout(INFERENCE_TIMEOUT), httpx.AsyncClient(timeout=INFERENCE_TIMEOUT) as client:
        response = await client.post(CHAT_URL, json=payload, headers={"x-api-key": os.environ["LYZR_API_KEY"].strip()})
        response.raise_for_status()
    try:
        return _validate(response.json(), json.loads(message)["recommendation"])
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise InvalidExplanation from exc
