"""Warehouse, place search, road routes (all outside services mocked), transport quotes and driver selection."""
import httpx
import pytest

from app import cache
from app.services import geo_service as geo
from app.services import transport
from test_d5 import clean5, hdr, teardown5  # noqa: F401  (clean5 is a fixture)
from test_fpo import _manager, world  # noqa: F401  (world is a fixture)
from test_deals import Trade
from test_reliability import STACK_UP

LINE = {"type": "LineString", "coordinates": [[77.5451, 13.016], [76.9144, 12.6368]]}
WAREHOUSE = {"warehouse_name": "Yeshwanthpur APMC Godown", "warehouse_address": "Yeshwanthpur, Bengaluru, Karnataka",
             "warehouse_district": "Bengaluru Urban", "warehouse_lat": 13.016, "warehouse_lng": 77.5451, "own_cost_per_km": 28}


class Net:
    """Stands in for the outside services. `down` holds the parts of an address that must fail."""
    def __init__(self):
        self.calls, self.down, self.metres = [], set(), 114_200

    async def fetch(self, url, params):
        self.calls.append(url)
        if any(d in url for d in self.down):
            raise httpx.ConnectTimeout("down")
        if "/route/" in url:
            return {"code": "Ok", "routes": [{"distance": self.metres, "duration": 8700, "geometry": LINE}]}
        if "photon" in url:
            return {"features": [
                {"properties": {"name": "Sample Market", "city": "Mandya", "county": "Mandya", "state": "Karnataka", "countrycode": "IN"},
                 "geometry": {"coordinates": [76.5, 12.9]}},
                {"properties": {"name": "Elsewhere", "countrycode": "TR"}, "geometry": {"coordinates": [30.2, 38.0]}}]}
        row = {"name": "Backup Town", "display_name": "Backup Town, India", "lat": "12.9", "lon": "76.5",
               "address": {"town": "Backup Town", "state_district": "Mandya", "state": "Karnataka"}}
        return row if "/reverse" in url else [row]


@pytest.fixture
def net(monkeypatch):
    n = Net()
    monkeypatch.setattr(geo, "_fetch", n.fetch)
    monkeypatch.setattr(geo, "_resting", {})
    geo._memory.clear()
    return n


@pytest.fixture
def no_valkey(monkeypatch):
    monkeypatch.setattr(cache, "redis", None)          # every call must fall back to this process's own cache


# ---- places

async def test_search_mixes_known_places_with_photon_and_is_cached(net, no_valkey):
    hits = await geo.search("Yeshwanthpur")
    assert hits[0]["label"].startswith("Yeshwanthpur APMC") and hits[1]["label"] == "Sample Market"
    assert hits[1] == {"label": "Sample Market", "address": "Sample Market, Mandya, Karnataka", "district": "Mandya",
                       "state": "Karnataka", "lat": 12.9, "lng": 76.5}                # and nothing outside India
    await geo.search("yeshwanthpur ")
    assert len(net.calls) == 1
    assert await geo.search("ab") == [] and len(net.calls) == 1


async def test_search_falls_back_to_nominatim_then_to_known_places(net, no_valkey):
    net.down = {"photon"}
    assert [h["label"] for h in await geo.search("Backup")] == ["Backup Town"]
    net.down = {"photon", "nominatim"}
    assert (await geo.search("Mandya"))[0]["label"] == "Mandya"
    with pytest.raises(geo.GeoDown):
        await geo.search("Nowhere in the list")


async def test_reverse_keeps_the_pin_and_survives_an_outage(net, no_valkey):
    hit = await geo.reverse(12.91234, 76.51234)
    assert hit["label"] == "Sample Market" and (hit["lat"], hit["lng"]) == (12.91234, 76.51234)
    net.down = {"photon", "nominatim"}
    assert (await geo.reverse(12.53, 76.9))["label"] == "Near Mandya"
    with pytest.raises(geo.GeoDown):
        await geo.reverse(28.6, 77.2)


async def test_a_lot_with_only_a_village_name_gets_coordinates(net, no_valkey):
    assert await geo.resolve_place("Karekudu", "Mandya") == (12.6368, 76.9144)        # other spelling of Keregodu
    assert await geo.resolve_place("Keregodu FPO yard", "Mandya") == (12.6368, 76.9144)
    assert net.calls == []
    assert await geo.resolve_place("Unlisted village", "Mandya") == (12.9, 76.5)
    net.down = {"photon", "nominatim"}
    assert await geo.resolve_place("Another village", "Mandya") == (12.5239, 76.8962)     # the district town


async def test_a_service_that_is_down_is_not_asked_again_for_a_minute(net, no_valkey):
    net.down = {"photon"}
    await geo.search("Backup")
    await geo.search("Backup two")
    assert sum("photon" in u for u in net.calls) == 1 and sum("nominatim" in u for u in net.calls) == 2
    geo._resting.clear()                                                              # the minute is over
    net.down = set()
    assert (await geo.search("Backup three"))[0]["label"] == "Sample Market"


# ---- routes

async def test_road_distance_comes_from_osrm_and_is_cached(net, no_valkey):
    r = await geo.get_driving_route(13.016, 77.5451, 12.6368, 76.9144)
    assert r == {"distance_km": 114.2, "duration_minutes": 145, "route_geojson": LINE, "distance_source": "osrm_road"}
    await geo.get_driving_route(13.01601, 77.54511, 12.6368, 76.9144)                 # same place to 4 decimals
    assert len(net.calls) == 1


async def test_second_router_then_a_marked_estimate(net, no_valkey):
    net.down = {"project-osrm"}
    assert (await geo.get_driving_route(13.0, 77.5, 12.6, 76.9))["distance_source"] == "osrm_road"
    geo._resting.clear()
    net.down = {"/route/"}
    r = await geo.get_driving_route(12.9716, 77.5946, 12.5242, 76.8958)
    assert r["distance_source"] == "estimated_road_fallback" and r["route_geojson"] is None
    assert r["distance_km"] == round(geo.haversine_km(12.9716, 77.5946, 12.5242, 76.8958) * 1.32, 1)
    until, _ = geo._memory["geo:route:77.5946,12.9716;76.8958,12.5242"]
    assert until - __import__("time").monotonic() <= geo.FALLBACK_TTL_S               # the real distance soon takes over


# ---- sums

def test_freight_sums_match_the_worked_example():
    d = {"capacity_quintals": 40, "rate_per_km": 18, "loader_fee_flat": 0}
    assert transport.effective_km(114.2, "ONE_WAY") == 114.2 and transport.effective_km(114.2, "ROUND_TRIP") == 228.4
    v = transport.compare(114.2, 28, 20, d)
    assert (round(114.2 * 28), v["driver_total_cost"], v["savings_vs_own_fleet"], v["savings_pct"]) == (3198, 2056, 1142, 35.7)
    assert transport.compare(114.2, 28, 20, {**d, "loader_fee_flat": 400})["driver_total_cost"] == 2456
    assert transport.compare(100, 28, 90, d)["trips"] == 3 and transport.compare(100, 28, 90, d)["driver_total_cost"] == 5400
    assert transport.compare(0, 28, 20, d)["savings_pct"] == 0


# ---- the whole flow over HTTP

@pytest.mark.skipif(not STACK_UP, reason="docker compose stack is not running")
def test_warehouse_quote_and_driver_selection(world, net):
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as client:
        t = Trade(client)
        run = client.portal.call
        for k in run(cache.redis.keys, "geo:*"):
            run(cache.redis.delete, k)
        fpo_id = t.v("SELECT fpo_id::text FROM collection_points WHERE name = 'D4 test yard'")
        _, m = _manager(client, t, fpo_id)
        t.verify()
        buyer = lambda method, path, **kw: client.request(method, path, headers=hdr(t.tb), **kw)
        cid = next(c["id"] for c in buyer("GET", "/api/clusters").json()["clusters"] if c["collection_point"]["name"] == "D4 test yard")
        quote = lambda **kw: buyer("POST", "/api/logistics/transport-quote", json={"cluster_id": cid, **kw})

        # warehouse: saved whole, readable by its owner only, and by the first version of the apps
        assert quote().json()["error"] == "NO_WAREHOUSE"
        assert buyer("GET", "/api/buyers/me/warehouse").json()["configured"] is False
        for bad in ({"own_cost_per_km": -1}, {"warehouse_lat": 0}, {"warehouse_name": " "}, {"default_trip_type": "TELEPORT"}):
            assert buyer("PUT", "/api/buyers/me/warehouse", json={**WAREHOUSE, **bad}).status_code == 422
        saved = buyer("PUT", "/api/buyers/me/warehouse", json=WAREHOUSE).json()
        assert saved == {**WAREHOUSE, "configured": True, "default_trip_type": "ONE_WAY"}
        assert buyer("GET", "/api/buyers/me/warehouse").json() == buyer("GET", "/api/buyer/logistics").json() == saved
        assert buyer("GET", "/api/buyers/00000000-0000-0000-0000-000000000001/warehouse").status_code == 403
        assert client.get("/api/buyers/me/warehouse").status_code == 401

        # places
        assert buyer("GET", "/api/geo/search?q=mandya").json()["results"][0]["label"] == "Mandya"
        assert buyer("GET", "/api/geo/reverse?lat=12.9&lng=76.5").json()["label"] == "Sample Market"
        assert buyer("GET", "/api/geo/reverse?lat=0&lng=0").status_code == 422

        # drivers: only the FPO or an administrator sets rates
        lot = next(c for c in buyer("GET", "/api/clusters").json()["clusters"] if c["id"] == cid)
        assert lot["origin_lat"] and lot["origin_village"] and lot["origin_district"]
        new = {"name": "Test driver", "phone": "+919800000299", "vehicle_type": "Bolero Pickup", "capacity_quintals": 900,
               "base_village": "Keregodu", "base_district": "Mandya", "lat": lot["origin_lat"], "lng": lot["origin_lng"],
               "rate_per_km": 5, "loader_fee_flat": 100, "fpo_verified": True}
        assert buyer("POST", "/api/drivers", json=new).status_code == 403
        made = client.post("/api/drivers", headers=hdr(m), json=new)
        assert made.status_code == 200, made.text
        did = made.json()["id"]
        try:
            assert made.json()["fpo_name"] and made.json()["is_sample"] is False
            assert client.post("/api/drivers", headers=hdr(m), json=new).status_code == 409
            big = buyer("GET", "/api/drivers?district=KA-MANDYA&min_capacity_qtl=500&available_only=true").json()["drivers"]
            assert [d["id"] for d in big] == [did]
            assert buyer("PATCH", f"/api/drivers/{did}", json={"rate_per_km": 1}).status_code == 403

            # quote: real road km, cheapest first, one way and round trip
            q = quote().json()
            assert (q["distance_km"], q["distance_source"], q["trip_type"], q["route_geojson"]) == (114.2, "osrm_road", "ONE_WAY", LINE)
            assert q["own_fleet_cost"] == 3198
            totals = [d["driver_total_cost"] for d in q["drivers"]]
            d = q["drivers"][0]
            assert totals == sorted(totals) and d["id"] == did and d["driver_total_cost"] == 671 and d["savings_vs_own_fleet"] == 2527
            assert all(x["trips"] == 1 for x in q["drivers"])
            land = q["landed"]
            assert land["own_fleet_total"] == round(land["crop_value"] + land["platform_fee"] + 3198, 2)
            assert land["platform_fee"] == pytest.approx(land["crop_value"] * 0.015, abs=0.01)
            r = quote(trip_type="ROUND_TRIP").json()
            assert (r["effective_km"], r["own_fleet_cost"], r["drivers"][0]["driver_total_cost"]) == (228.4, 6395, 1242)
            assert quote(warehouse_lat=12.3, warehouse_lng=76.6).json()["warehouse"]["warehouse_name"] == "Chosen location"
            lid = t.v("SELECT id::text FROM listings WHERE cluster_id = $1::uuid LIMIT 1", __import__("uuid").UUID(cid))
            assert buyer("POST", "/api/logistics/transport-quote", json={"lot_id": lid}).json()["cluster_id"] == cid

            # choosing a driver locks the price, even if the rate changes later
            s = buyer("POST", f"/api/lots/{cid}/select-driver", json={"driver_id": did, "trip_type": "ROUND_TRIP"})
            assert s.status_code == 200, s.text
            assert client.patch(f"/api/drivers/{did}", headers=hdr(m), json={"rate_per_km": 9}).json()["rate_per_km"] == 9
            q = quote().json()
            assert (q["selection"]["driver_id"], q["selection"]["total_cost"], q["selection"]["trip_type"]) == (did, 1242, "ROUND_TRIP")
            assert q["drivers"][0]["driver_total_cost"] == round(114.2 * 9 + 100)
            cards = buyer("GET", "/api/logistics/distances").json()
            assert cards["distances"][cid]["distance_km"] == 114.2 and cards["selections"][cid]["total_cost"] == 1242
            assert cards["selections"][cid]["landed_total"] == q["selection"]["landed_total"] == round(land["crop_value"] + land["platform_fee"] + 1242, 2)
            assert client.patch(f"/api/drivers/{did}", headers=hdr(m), json={"is_available": False}).status_code == 200
            assert buyer("POST", f"/api/lots/{cid}/select-driver", json={"driver_id": did}).status_code == 404
            assert did not in [x["id"] for x in quote().json()["drivers"]]

            # the choice follows the order to the buyer's deal and the FPO's dashboard
            t.c.portal.call(_deal, cid, t)
            assert buyer("GET", "/api/deals/mine").json()["deals"][0]["transport"]["name"] == "Test driver"
            assert quote().json()["landed"]["price_basis"] == "DEAL"
            seen = client.get("/api/fpo/settlements", headers=hdr(m)).json()["deals"]
            assert seen[0]["transport"]["total_cost"] == 1242

            # both routers down: the screen still works and says it is an estimate
            net.down = {"/route/"}
            for k in run(cache.redis.keys, "geo:route:*"):
                run(cache.redis.delete, k)
            assert quote().json()["distance_source"] == "estimated_road_fallback"
        finally:
            run(__import__("app.db").db.pool.execute, "DELETE FROM local_drivers WHERE phone = '+919800000299'")
            for k in run(cache.redis.keys, "geo:*"):
                run(cache.redis.delete, k)


async def _deal(cid, t):
    """A bare deal for this buyer, as a won auction would leave it."""
    from app import db
    from app.api.auth import decode
    buyer = decode(t.tb)["sub"]
    async with db.pool.acquire() as c, c.transaction():
        bid = await c.fetchval("""INSERT INTO bids (cluster_id, buyer_id, price_per_qtl, min_qty_qtl, status, idempotency_key)
                                  VALUES ($1::uuid, $2::uuid, 3000, 1, 'DEAL', 'test-logistics') RETURNING id""", cid, buyer)
        did = await c.fetchval("""INSERT INTO deals (cluster_id, bid_id, buyer_id, qty_qtl, price_per_qtl, gross_value, platform_fee, status, pickup_by)
                                  VALUES ($1::uuid, $2, $3::uuid, 1, 3000, 3000, 45, 'CONFIRMED', current_date + 2) RETURNING id""", cid, bid, buyer)
        await c.execute("""INSERT INTO deal_lots (deal_id, listing_id, agreed_qtl)
                           SELECT $1, id, qty_qtl FROM listings WHERE cluster_id = $2::uuid LIMIT 1""", did, cid)
