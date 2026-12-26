"""Buyer warehouse and freight rate, place search, road-distance transport quotes, and FPO-verified local drivers."""
import asyncio
import math
import re
import uuid

import asyncpg
from fastapi import APIRouter, Depends

from .. import db
from ..services import geo_service, transport
from ..services.bidding import FEE_RATE
from .auth import ApiError, require

router = APIRouter(prefix="/api")

DEFAULT_COST_PER_KM = 28.0
NEAR_KM = 60                      # a driver based this close to the lot is "local"
SHOW_DRIVERS = 6
INDIA = ((6, 38), (68, 98))       # a pin dropped at sea or abroad is a slip


def _text(body: dict, key: str, limit: int = 80) -> str:
    value = " ".join(str(body.get(key) or "").split())
    if not value or len(value) > limit:
        raise ApiError(422, "BAD_VALUE", message=f"Check {key.replace('_', ' ')}.")
    return value


def _optional(body: dict, key: str, limit: int) -> str | None:
    return " ".join(str(body.get(key) or "").split())[:limit] or None


def _number(body: dict, key: str, low: float, high: float) -> float:
    try:
        value = float(body.get(key))
    except (TypeError, ValueError):
        value = math.nan
    if not low <= value <= high:                  # also refuses NaN
        raise ApiError(422, "BAD_VALUE", message=f"Check {key.replace('_', ' ')}.")
    return value


def _point(body: dict, lat: str, lng: str) -> tuple[float, float]:
    try:
        return _number(body, lat, *INDIA[0]), _number(body, lng, *INDIA[1])
    except ApiError:
        raise ApiError(422, "BAD_VALUE", message="Choose a place in India.")


def _uuid(value) -> str:
    try:
        return str(uuid.UUID(str(value)))
    except ValueError:
        raise ApiError(404, "NOT_FOUND")


def _trip(value, default: str = "ONE_WAY") -> str:
    if value in (None, ""):
        return default
    if value not in transport.TRIP_TYPES:
        raise ApiError(422, "BAD_VALUE", message="Choose one way or round trip.")
    return value


def _buyer_only(who: dict) -> str:
    if who["role"] == "admin":                    # admin may look at buyer screens but has no warehouse or orders
        raise ApiError(403, "FORBIDDEN")
    return who["sub"]


# ---------------------------------------------------------------- warehouse

async def _settings(buyer_id: str) -> dict:
    r = await db.pool.fetchrow("SELECT * FROM buyer_logistics WHERE buyer_id = $1::uuid", buyer_id)
    if not r:
        return {"configured": False, "warehouse_name": None, "warehouse_address": None, "warehouse_district": None,
                "warehouse_lat": None, "warehouse_lng": None, "own_cost_per_km": DEFAULT_COST_PER_KM, "default_trip_type": "ONE_WAY"}
    return {"configured": True, **{k: r[k] for k in ("warehouse_name", "warehouse_address", "warehouse_district", "warehouse_lat",
                                                     "warehouse_lng", "default_trip_type")},
            "own_cost_per_km": float(r["own_cost_per_km"])}


@router.get("/buyers/me/warehouse")
@router.get("/buyer/logistics")                   # the address used by the first version of the apps
async def get_warehouse(who: dict = Depends(require("buyer"))):
    return await _settings(who["sub"])


@router.get("/buyers/{buyer_id}/warehouse")
async def get_buyer_warehouse(buyer_id: str, who: dict = Depends(require("buyer"))):
    bid = _uuid(buyer_id)
    if who["role"] != "admin" and bid != who["sub"]:
        raise ApiError(403, "FORBIDDEN")
    return await _settings(bid)


@router.put("/buyers/me/warehouse")
@router.post("/buyer/logistics")                  # the Buyer app's bridge sends GET and POST only
async def save_warehouse(body: dict, who: dict = Depends(require("buyer"))):
    lat, lng = _point(body, "warehouse_lat", "warehouse_lng")
    await db.pool.execute("""INSERT INTO buyer_logistics (buyer_id, warehouse_name, warehouse_lat, warehouse_lng, own_cost_per_km,
            warehouse_address, warehouse_district, default_trip_type) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (buyer_id) DO UPDATE SET warehouse_name = $2, warehouse_lat = $3, warehouse_lng = $4, own_cost_per_km = $5,
            warehouse_address = $6, warehouse_district = $7, default_trip_type = $8, updated_at = now()""",
                          _buyer_only(who), _text(body, "warehouse_name"), lat, lng, _number(body, "own_cost_per_km", 1, 1000),
                          _optional(body, "warehouse_address", 300), _optional(body, "warehouse_district", 80),
                          _trip(body.get("default_trip_type")))
    return await _settings(who["sub"])


# ---------------------------------------------------------------- places

_places = require("buyer", "fpo_manager", "admin")


@router.get("/geo/search")
async def geo_search(q: str = "", _: dict = Depends(_places)):
    try:
        return {"results": await geo_service.search(q)}
    except geo_service.GeoDown:
        raise ApiError(503, "GEO_DOWN", message="Place search is not answering. Tap the map or choose a hub.")


@router.get("/geo/reverse")
async def geo_reverse(lat: float, lng: float, _: dict = Depends(_places)):
    lat, lng = _point({"lat": lat, "lng": lng}, "lat", "lng")
    try:
        return await geo_service.reverse(lat, lng)
    except geo_service.GeoDown:
        raise ApiError(503, "GEO_DOWN", message="Could not read the address here. You can type a name instead.")


# ---------------------------------------------------------------- drivers

def _driver(r) -> dict:
    return {"id": str(r["id"]), **{k: r[k] for k in (
        "name", "phone", "vehicle_type", "base_village", "base_district", "lat", "lng", "includes_loaders", "fpo_verified",
        "fpo_name", "completed_trips", "is_available", "is_sample")},
            "capacity_quintals": float(r["capacity_quintals"]), "rate_per_km": float(r["rate_per_km"]),
            "loader_fee_flat": float(r["loader_fee_flat"]), "rating": None if r["rating"] is None else float(r["rating"])}


@router.get("/drivers")
async def drivers(district: str | None = None, min_capacity_qtl: float = 0, available_only: bool = False,
                  _: dict = Depends(_places)):
    name = re.sub(r"^[A-Z]{2}-", "", district).replace("_", " ") if district else None     # 'KA-MANDYA' or 'Mandya'
    rows = await db.pool.fetch("""SELECT * FROM local_drivers WHERE ($1::text IS NULL OR lower(base_district) = lower($1))
        AND capacity_quintals >= $2 AND (is_available OR NOT $3) ORDER BY base_district, rate_per_km""",
                               name, min_capacity_qtl, available_only)
    return {"drivers": [_driver(r) for r in rows]}


@router.patch("/drivers/{driver_id}")
async def update_driver(driver_id: str, body: dict, _: dict = Depends(require("fpo_manager", "admin"))):
    """Change only what is sent. Buyers see it on their next quote; quotes already locked in keep their price."""
    def number(key, low, high):
        return _number(body, key, low, high) if body.get(key) is not None else None
    flags = [body.get(k) if isinstance(body.get(k), bool) else None for k in ("fpo_verified", "is_available", "includes_loaders")]
    r = await db.pool.fetchrow("""UPDATE local_drivers SET rate_per_km = COALESCE($2, rate_per_km),
        loader_fee_flat = COALESCE($3, loader_fee_flat), fpo_verified = COALESCE($4, fpo_verified),
        is_available = COALESCE($5, is_available), includes_loaders = COALESCE($6, includes_loaders), updated_at = now()
        WHERE id = $1::uuid RETURNING *""",
                               _uuid(driver_id), number("rate_per_km", 1, 1000), number("loader_fee_flat", 0, 10000), *flags)
    if not r:
        raise ApiError(404, "NOT_FOUND")
    return _driver(r)


@router.post("/drivers")
async def save_driver(body: dict, who: dict = Depends(require("fpo_manager", "admin"))):
    """Add a driver (with an id: change one, as PATCH does)."""
    if body.get("id"):
        return await update_driver(body["id"], body, who)
    phone = _text(body, "phone", 16)
    if not re.fullmatch(r"\+?\d{10,13}", phone):
        raise ApiError(422, "BAD_VALUE", message="Check the phone number.")
    lat, lng = _point(body, "lat", "lng")
    fpo = await db.pool.fetchval("SELECT f.name FROM fpo_managers m JOIN fpos f ON f.id = m.fpo_id WHERE m.id = $1::uuid", who["sub"])
    r = await db.pool.fetchrow("""INSERT INTO local_drivers (name, phone, vehicle_type, capacity_quintals, base_village, base_district,
            lat, lng, rate_per_km, includes_loaders, loader_fee_flat, fpo_verified, fpo_name, is_available)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) ON CONFLICT (phone) DO NOTHING RETURNING *""",
        _text(body, "name"), phone, _text(body, "vehicle_type", 40), _number(body, "capacity_quintals", 1, 1000),
        _optional(body, "base_village", 80), _text(body, "base_district", 40), lat, lng, _number(body, "rate_per_km", 1, 1000),
        body.get("includes_loaders") is True, _number({"loader_fee_flat": 0, **body}, "loader_fee_flat", 0, 10000),
        body.get("fpo_verified") is True, fpo or _optional(body, "fpo_name", 80), body.get("is_available") is not False)
    if not r:
        raise ApiError(409, "PHONE_TAKEN", message="A driver with this phone number is already listed.")
    return _driver(r)


# ---------------------------------------------------------------- quotes

_LOT = """SELECT c.id::text, c.code, c.total_qtl, c.min_ask, c.status, cr.name_en AS crop, cp.name AS point, ds.name AS district,
       ST_Y(cp.geog::geometry) AS lat, ST_X(cp.geog::geometry) AS lng, b.price_per_qtl AS best_price
FROM clusters c JOIN collection_points cp ON cp.id = c.collection_point_id JOIN crops cr ON cr.code = c.crop_code
JOIN districts ds ON ds.code = cp.district_code LEFT JOIN bids b ON b.id = c.best_bid_id """


async def _lot(lot_id) -> dict:
    """A cluster, or the cluster a single farmer lot belongs to, with where it is collected."""
    r = await db.pool.fetchrow(_LOT + """WHERE c.id = $1::uuid OR c.id = (SELECT cluster_id FROM listings WHERE id = $1::uuid)
                                         LIMIT 1""", _uuid(lot_id))
    if not r:
        raise ApiError(404, "NOT_FOUND")
    lot = dict(r)
    if lot["lat"] is None or not (lot["lat"] or lot["lng"]):          # 0,0 is an unset location
        found = await geo_service.resolve_place(lot["point"], lot["district"])
        if not found:
            raise ApiError(409, "NO_LOCATION", message="This collection point has no location yet.")
        lot["lat"], lot["lng"] = found
    return lot


def _value(lot: dict, deal) -> dict:
    """What the crop costs the buyer: at their deal price, else the best bid, else the lowest ask. The buyer is invoiced the fee."""
    qty = float(deal["qty_qtl"] if deal else lot["total_qtl"])
    price, basis = ((deal["price_per_qtl"], "DEAL") if deal else (lot["best_price"], "BEST_BID") if lot["best_price"] is not None
                    else (lot["min_ask"], "MIN_ASK"))
    if price is None:
        return {"qty": qty, "price_per_qtl": None, "price_basis": basis, "crop_value": None, "platform_fee": None}
    value = round(qty * float(price), 2)
    return {"qty": qty, "price_per_qtl": float(price), "price_basis": basis, "crop_value": value,
            "platform_fee": round(value * float(FEE_RATE), 2)}


def _landed(v: dict, freight: float) -> float | None:
    return None if v["crop_value"] is None else round(v["crop_value"] + v["platform_fee"] + freight, 2)


async def _quote(lot: dict, buyer_id: str, s: dict, trip: str) -> dict:
    route = await geo_service.get_driving_route(s["warehouse_lat"], s["warehouse_lng"], lot["lat"], lot["lng"])
    km = transport.effective_km(route["distance_km"], trip)
    own = round(km * s["own_cost_per_km"])
    deal = await db.pool.fetchrow("""SELECT qty_qtl, price_per_qtl FROM deals WHERE cluster_id = $1::uuid AND buyer_id = $2::uuid
                                     AND status <> 'CANCELLED' ORDER BY created_at DESC LIMIT 1""", lot["id"], buyer_id)
    value = _value(lot, deal)
    qty = value.pop("qty")
    near = [transport.compare(km, s["own_cost_per_km"], qty, _driver(r))
            for r in await db.pool.fetch("SELECT * FROM local_drivers WHERE fpo_verified AND is_available")
            if geo_service.haversine_km(r["lat"], r["lng"], lot["lat"], lot["lng"]) <= NEAR_KM]
    options = [d for d in near if d["trips"] == 1] or near             # several trips only when no vehicle takes it in one
    options.sort(key=lambda d: (d["driver_total_cost"], -(d["rating"] or 0)))
    return {"cluster_id": lot["id"], "cluster_code": lot["code"], "crop_name": lot["crop"], "qty_qtl": qty,
            "origin": {"name": lot["point"], "village": geo_service.village_of(lot["point"]), "district": lot["district"], "lat": lot["lat"], "lng": lot["lng"]},
            "warehouse": s, "trip_type": trip, **route, "effective_km": km, "own_cost_per_km": s["own_cost_per_km"],
            "own_fleet_cost": own,
            "landed": {**value, "own_fleet_total": _landed(value, own)},
            "drivers": [{**d, "landed_total": _landed(value, d["driver_total_cost"])} for d in options[:SHOW_DRIVERS]]}


@router.post("/logistics/transport-quote")
async def transport_quote(body: dict, who: dict = Depends(require("buyer"))):
    """Road distance from the buyer's warehouse to a lot, own-fleet freight, and local drivers, cheapest first."""
    lot, s = await _lot(body.get("cluster_id") or body.get("lot_id")), await _settings(who["sub"])
    if body.get("warehouse_lat") is not None or body.get("warehouse_lng") is not None:
        lat, lng = _point(body, "warehouse_lat", "warehouse_lng")
        s = {**s, "configured": True, "warehouse_lat": lat, "warehouse_lng": lng, "warehouse_name": "Chosen location",
             "warehouse_address": None, "warehouse_district": None}
    if not s["configured"]:
        raise ApiError(409, "NO_WAREHOUSE", message="Set your warehouse first.")
    quote = await _quote(lot, who["sub"], s, _trip(body.get("trip_type"), s["default_trip_type"]))
    chosen = (await transport.for_buyer(who["sub"])).get(lot["id"])
    if chosen:
        chosen["landed_total"] = _landed(quote["landed"], chosen["total_cost"])
    return {**quote, "selection": chosen}


@router.get("/logistics/distances")
async def distances(who: dict = Depends(require("buyer"))):
    """Road km from the warehouse to every lot on the market, and the drivers already chosen, for the lot cards."""
    chosen, s = await transport.for_buyer(who["sub"]), await _settings(who["sub"])
    out = {"distances": {}, "selections": chosen}
    lots = await db.pool.fetch(_LOT + "WHERE c.status IN ('OPEN','READY','BIDDING','CONFIRMING','DEAL') AND c.listing_count > 0 ORDER BY c.code LIMIT 200")
    deals = {str(r["cluster_id"]): r for r in await db.pool.fetch(
        "SELECT cluster_id, qty_qtl, price_per_qtl FROM deals WHERE buyer_id = $1::uuid AND status <> 'CANCELLED'", who["sub"])}
    for r in lots:
        if r["id"] in chosen:
            chosen[r["id"]]["landed_total"] = _landed(_value(r, deals.get(r["id"])), chosen[r["id"]]["total_cost"])
    if not s["configured"]:
        return out
    points = {(r["lat"], r["lng"]) for r in lots if r["lat"] is not None}
    routes = dict(zip(points, await asyncio.gather(*(
        geo_service.get_driving_route(s["warehouse_lat"], s["warehouse_lng"], *p) for p in points))))
    for r in lots:
        if route := routes.get((r["lat"], r["lng"])):
            out["distances"][r["id"]] = {k: route[k] for k in ("distance_km", "duration_minutes", "distance_source")}
    return out


@router.post("/lots/{lot_id}/select-driver")
async def select_driver(lot_id: str, body: dict, who: dict = Depends(require("buyer"))):
    """Lock in a driver at today's price for this lot. Nobody is called or messaged: the buyer rings the driver."""
    buyer = _buyer_only(who)
    lot, s = await _lot(lot_id), await _settings(buyer)
    if not s["configured"]:
        raise ApiError(409, "NO_WAREHOUSE", message="Set your warehouse first.")
    row = await db.pool.fetchrow("SELECT * FROM local_drivers WHERE id = $1::uuid AND fpo_verified AND is_available",
                                 _uuid(body.get("driver_id")))
    if not row:
        raise ApiError(404, "NOT_FOUND", message="That driver is not available.")
    q = await _quote(lot, buyer, s, _trip(body.get("trip_type"), s["default_trip_type"]))
    d = transport.compare(q["effective_km"], s["own_cost_per_km"], q["qty_qtl"], _driver(row))
    try:
        await db.pool.execute("""INSERT INTO driver_requests (cluster_id, buyer_id, driver_id, distance_km, rate_per_km, trip_type, trips,
                loader_fee, total_cost, own_fleet_cost, distance_source, warehouse_name)
            VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10, $11, $12) ON CONFLICT (cluster_id, buyer_id)
            DO UPDATE SET driver_id = $3::uuid, distance_km = $4, rate_per_km = $5, trip_type = $6, trips = $7, loader_fee = $8,
                total_cost = $9, own_fleet_cost = $10, distance_source = $11, warehouse_name = $12, created_at = now()""",
                              lot["id"], buyer, d["id"], q["distance_km"], d["rate_per_km"], q["trip_type"], d["trips"],
                              d["loader_fee_flat"], d["driver_total_cost"], q["own_fleet_cost"], q["distance_source"], s["warehouse_name"])
    except asyncpg.ForeignKeyViolationError:
        raise ApiError(404, "NOT_FOUND")
    return {"ok": True, "selection": (await transport.for_buyer(buyer))[lot["id"]]}
