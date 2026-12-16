"""Market advice and optional model explanations for authenticated screens."""
import asyncio
import json
import logging
import os
import re

from fastapi import APIRouter, Depends

from .. import db
from ..services import advisor, lyzr
from .auth import ApiError, require

log = logging.getLogger("advice")
router = APIRouter(prefix="/api")
who_ok = Depends(require("agent", "buyer", "admin"))
MODEL = os.getenv("ADVICE_MODEL", "claude-haiku-5-5")
PRICE_IN, PRICE_OUT = 0.10 / 1e6, 0.50 / 1e6           # USD per token for the default model (claude-haiku-5-5)
NUM = re.compile(r"\d[\d,]*(?:\.\d+)?")


def numbers_in(text: str) -> set[str]:
    return {m.replace(",", "") for m in NUM.findall(text)}


def allowed_numbers(advice: dict) -> set[str]:
    return numbers_in(json.dumps(advice, default=str))


def check_text(text: str, advice: dict) -> bool:
    """True when every number in the text appears in the advice (the model may not invent or compute a figure)."""
    return numbers_in(text) <= allowed_numbers(advice)


async def _resolve(crop: str | None, collection_point_id: str | None, cluster_id: str | None, who: dict):
    level = None
    if cluster_id:
        r = await db.pool.fetchrow("SELECT collection_point_id::text AS cp, crop_code, urgency_level FROM clusters WHERE id = $1::uuid", cluster_id)
        if not r:
            raise ApiError(404, "NOT_FOUND")
        collection_point_id, crop, level = r["cp"], r["crop_code"], r["urgency_level"]
    if not crop or not collection_point_id:
        raise ApiError(422, "MISSING_PARAMS")
    if who["role"] == "agent":
        allowed = await db.pool.fetchval("""
            SELECT EXISTS (SELECT 1 FROM collection_points cp JOIN agents a ON a.fpo_id = cp.fpo_id
                           WHERE a.id = $1::uuid AND a.active AND cp.id = $2::uuid)
        """, who["sub"], collection_point_id)
        if not allowed:
            raise ApiError(404, "NOT_FOUND")
    a = await advisor.advise(db.pool, crop=crop, collection_point_id=collection_point_id, urgency_level=level)
    if not a:
        raise ApiError(404, "NO_PRICE_DATA")
    return a


@router.get("/advice")
async def get_advice(crop: str | None = None, collection_point_id: str | None = None, cluster_id: str | None = None, who: dict = who_ok):
    try:
        return await _resolve(crop, collection_point_id, cluster_id, who)
    except ValueError:
        raise ApiError(404, "NOT_FOUND")


async def _log(who, crop, source, model=None, tin=None, tout=None):
    cost = (tin or 0) * PRICE_IN + (tout or 0) * PRICE_OUT if tin is not None and tout is not None else None
    await db.pool.execute("""INSERT INTO advice_log (who, crop_code, source, model, input_tokens, output_tokens, cost_usd)
                             VALUES ($1, $2, $3, $4, $5, $6, $7)""", who, crop, source, model, tin, tout, cost)


def _ask_model(advice: dict):
    """One Messages API call. Returns (text, input_tokens, output_tokens). Raises on any problem (the caller falls back)."""
    import anthropic                                        # optional dependency: only needed when ANTHROPIC_API_KEY is set
    client = anthropic.Anthropic()
    r = client.messages.create(
        model=MODEL, max_tokens=500, output_config={"effort": "low"},
        system=("You explain a crop sell-or-hold result to an FPO agent in 3 to 5 short plain sentences. Use only the numbers that appear in the "
                "JSON you are given, exactly as written. Never compute, round or invent a number. Say the range and the confidence. "
                "End with: This is a forecast, not a promise. The farmer decides."),
        messages=[{"role": "user", "content": json.dumps(advice, default=str)}])
    if r.stop_reason == "refusal":
        raise RuntimeError("refused")
    text = "".join(b.text for b in r.content if b.type == "text").strip()
    return text, r.usage.input_tokens, r.usage.output_tokens


@router.post("/advice/explain")
async def explain(body: dict, who: dict = who_ok):
    advice = await _resolve(body.get("crop"), body.get("collection_point_id"), body.get("cluster_id"), who)
    text, source = advisor.template_explanation(advice), "TEMPLATE"
    provider = os.getenv("ADVICE_PROVIDER", "").strip().lower()
    if provider == "lyzr" and lyzr.configured():
        try:
            text = await lyzr.explain(advice)
        except lyzr.InvalidExplanation:
            outcome = "MODEL_REJECTED"
        except Exception as exc:
            log.warning("Lyzr unavailable (%s), using template", type(exc).__name__)
            outcome = "MODEL_FAILED"
        else:
            source = outcome = "MODEL"
        await _log(who["sub"], advice["crop"], outcome, "lyzr")
    elif provider in ("", "anthropic") and os.getenv("ANTHROPIC_API_KEY"):
        try:
            t, tin, tout = await asyncio.to_thread(_ask_model, advice)
            if t and check_text(t, advice):
                text, source = t, "MODEL"
                await _log(who["sub"], advice["crop"], "MODEL", MODEL, tin, tout)
            else:
                await _log(who["sub"], advice["crop"], "MODEL_REJECTED", MODEL, tin, tout)     # it quoted a number we did not give it
        except Exception:
            log.exception("advice explanation failed; using the template")
            await _log(who["sub"], advice["crop"], "MODEL_FAILED")
    else:
        await _log(who["sub"], advice["crop"], "TEMPLATE")
    return {"advice": advice, "explanation": text, "source": source}
