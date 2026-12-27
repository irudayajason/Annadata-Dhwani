"""Exercise the real advice routes with an isolated database stub and simulated Studio."""
import asyncio
import json
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi import FastAPI
from fastapi.responses import JSONResponse

from app.api import advice, auth
from app.services import lyzr

RESULT = {"why": "The nearby market offers a higher net return.",
          "uncertainty": "Local prices can change.", "check": "Check the transport quote."}
PATH = "/api/advice/explain"


@pytest.fixture
async def client(monkeypatch):
    monkeypatch.setenv("ADVICE_PROVIDER", "lyzr")
    monkeypatch.setenv("LYZR_AGENT_ID", "test-agent")
    monkeypatch.setenv("LYZR_USER_ID", "test-user")
    monkeypatch.setenv("LYZR_API_KEY", "test-only")
    pool = AsyncMock()
    pool.fetchrow.return_value = {"cp": "private-yard", "crop_code": "ragi", "urgency_level": "LOW"}
    pool.fetchval.return_value = True
    monkeypatch.setattr(advice.db, "pool", pool)
    data = dict(crop="ragi", basis="DISTRICT_7D", confidence="MEDIUM", data_days=15,
                recommendation="SELL_AT", reason_codes=["BETTER_PRICE_NEARBY"],
                options=[dict(kind="SELL_HERE", net_per_qtl=3400),
                         dict(kind="SELL_AT", net_per_qtl=3680, mandi="private-market", distance_km=18)])
    monkeypatch.setattr(advice.advisor, "advise", AsyncMock(return_value=data))
    app = FastAPI()
    app.include_router(advice.router)

    @app.exception_handler(auth.ApiError)
    async def error(request, exc):
        return JSONResponse(exc.body, status_code=exc.status)

    lyzr._request.cache_clear()
    headers = {"Authorization": "Bearer " + auth.make_token("private-agent", "agent")}
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test", headers=headers) as api:
        yield api
    lyzr._request.cache_clear()


@pytest.fixture
def studio(monkeypatch):
    replies = AsyncMock(return_value=httpx.Response(200, json={"response": json.dumps(RESULT)}))

    async def send(self, request):
        response = await replies(request)
        response.request = request
        return response

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", send)
    return replies


async def test_lyzr_route(client, studio):
    async def post():
        return (await client.post(PATH, json={"cluster_id": "private-cluster"})).json()

    first, second = await asyncio.gather(post(), post())
    assert first == second == await post()
    assert first["source"] == "MODEL" and first["explanation"] == " ".join(RESULT.values())
    studio.assert_awaited_once()
    request = studio.await_args.args[0]
    assert str(request.url) == lyzr.CHAT_URL and request.headers["x-api-key"] == "test-only"
    payload = json.loads(request.content)
    assert "private" not in payload["message"] and "3680" not in payload["message"]
    assert json.loads(payload["message"])["options"] == ["SELL_HERE", "SELL_AT"]
    assert "storage" in json.loads(payload["message"])["wording_rules"]      # a sell reply that mentions storage is rejected
    assert advice.db.pool.execute.await_args.args[-1] is None
    advice.advisor.advise.return_value["price_date"] = "2026-12-15"
    await post()
    assert studio.await_count == 2
    assert json.loads(studio.await_args.args[0].content)["session_id"] != payload["session_id"]
    advice.advisor.advise.return_value = None
    assert (await post())["error"] == "NO_PRICE_DATA"
    advice.db.pool.fetchval.return_value = False
    assert (await post())["error"] == "NOT_FOUND"
    assert studio.await_count == 2


@pytest.mark.parametrize("bad", [
    {}, dict.fromkeys(RESULT, ""), dict(RESULT, why="Earn ₹500."), dict(RESULT, check="Wait to sell."),
    dict(RESULT, why="Sell locally."), dict(RESULT, extra=True), dict(RESULT, check="x"*151),
    dict(RESULT, why="<script>"), dict(RESULT, why=None), "invalid JSON",
])
async def test_rejection_is_not_cached(client, studio, bad):
    studio.return_value = httpx.Response(200, json={"response": bad})
    result = await client.post(PATH, json={"cluster_id": "test"})
    assert result.json()["source"] == "TEMPLATE"
    assert advice.db.pool.execute.await_args.args[3] == "MODEL_REJECTED"
    studio.return_value = httpx.Response(200, json={"response": RESULT})
    assert (await client.post(PATH, json={"cluster_id": "test"})).json()["source"] == "MODEL"


@pytest.mark.parametrize("failure", [httpx.ReadTimeout("slow"), httpx.Response(429), httpx.Response(503)])
async def test_unavailable(client, studio, failure):
    studio.side_effect = [failure]
    result = await client.post(PATH, json={"cluster_id": "test"})
    assert result.json()["source"] == "TEMPLATE"
    assert advice.db.pool.execute.await_args.args[3] == "MODEL_FAILED"
    studio.assert_awaited_once()


async def test_missing_key_and_get(client, studio, monkeypatch):
    assert (await client.get("/api/advice?cluster_id=test")).status_code == 200
    monkeypatch.delenv("LYZR_API_KEY")
    assert (await client.post(PATH, json={"cluster_id": "test"})).json()["source"] == "TEMPLATE"
    studio.assert_not_awaited()


async def test_slow_response_fills_cache_after_template(client, studio, monkeypatch):
    release = asyncio.Event()

    async def slow(request):
        await release.wait()
        return httpx.Response(200, json={"response": RESULT})

    studio.side_effect = slow
    monkeypatch.setattr(lyzr, "SCREEN_TIMEOUT", 0.01)
    body = {"cluster_id": "test"}
    first = await client.post(PATH, json=body)
    assert first.json()["source"] == "TEMPLATE"
    release.set()
    await asyncio.gather(*lyzr._pending)
    monkeypatch.setattr(lyzr, "SCREEN_TIMEOUT", 8)
    second = await client.post(PATH, json=body)
    assert second.json()["source"] == "MODEL"
    studio.assert_awaited_once()
