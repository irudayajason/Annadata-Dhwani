"""Buyer warehouse settings, straight-line distance, and local driver comparison."""
import pytest

from app.api.logistics import haversine_km
from test_d5 import clean5, hdr, teardown5  # noqa: F401  (clean5 is a fixture)
from test_fpo import _manager, world  # noqa: F401  (world is a fixture)
from test_deals import Trade
from test_reliability import STACK_UP

BENGALURU = {"warehouse_name": "Bengaluru", "warehouse_lat": 12.9716, "warehouse_lng": 77.5946, "own_cost_per_km": 28}


def test_haversine_bengaluru_to_mandya():
    assert 85 < haversine_km(12.9716, 77.5946, 12.5242, 76.8958) < 95
    assert haversine_km(12.5, 76.9, 12.5, 76.9) == 0


@pytest.mark.skipif(not STACK_UP, reason="docker compose stack is not running")
def test_settings_comparison_request_and_who_may_edit(world):
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as client:
        t = Trade(client)
        fpo_id = t.v("SELECT fpo_id::text FROM collection_points WHERE name = 'D4 test yard'")
        _, m = _manager(client, t, fpo_id)
        t.verify()
        cid = client.get("/api/clusters", headers=hdr(t.tb)).json()["clusters"][0]["id"]

        assert client.get(f"/api/clusters/{cid}/transport", headers=hdr(t.tb)).json()["distance_km"] is None
        assert client.post("/api/buyer/logistics", headers=hdr(t.tb), json={**BENGALURU, "own_cost_per_km": -1}).status_code == 422
        assert client.post("/api/buyer/logistics", headers=hdr(t.tb), json=BENGALURU).json()["configured"]
        assert client.get("/api/buyer/logistics", headers=hdr(t.tb)).json()["warehouse_name"] == "Bengaluru"

        new = {"name": "Test driver", "phone": "+919800000299", "vehicle_type": "Bolero Pickup", "capacity_quintals": 1000,
               "base_district": "Mandya", "rate_per_km": 18, "fpo_verified": True}
        here = client.get(f"/api/clusters/{cid}/transport", headers=hdr(t.tb)).json()["origin"]
        new.update(lat=here["lat"], lng=here["lng"])
        assert client.post("/api/drivers", headers=hdr(t.tb), json=new).status_code == 403          # buyers cannot set rates
        made = client.post("/api/drivers", headers=hdr(m), json=new)
        assert made.status_code == 200, made.text
        try:
            v = client.get(f"/api/clusters/{cid}/transport", headers=hdr(t.tb)).json()
            d = next(x for x in v["drivers"] if x["id"] == made.json()["id"])
            assert v["own_cost"] == v["distance_km"] * 28 and d["cost"] == v["distance_km"] * 18
            assert d["savings"] == v["distance_km"] * 10 and d["trips"] == 1
            assert client.post(f"/api/clusters/{cid}/driver", headers=hdr(t.tb), json={"driver_id": d["id"]}).status_code == 200
            assert client.get(f"/api/clusters/{cid}/transport", headers=hdr(t.tb)).json()["requested_driver_id"] == d["id"]
            assert client.post("/api/drivers", headers=hdr(m), json={"id": d["id"], "rate_per_km": 20}).json()["rate_per_km"] == 20
            v = client.get(f"/api/clusters/{cid}/transport", headers=hdr(t.tb)).json()
            assert next(x for x in v["drivers"] if x["id"] == d["id"])["cost"] == v["distance_km"] * 20
        finally:
            t.c.portal.call(__import__("app.db").db.pool.execute, "DELETE FROM local_drivers WHERE phone = '+919800000299'")
