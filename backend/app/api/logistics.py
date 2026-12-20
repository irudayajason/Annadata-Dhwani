"""Buyer warehouse and freight settings, straight-line distance to a lot, and FPO-verified local drivers.

Distances are great-circle (haversine), not road distances: every screen must say "straight-line".
"""
import math
import re
import uuid

from fastapi import APIRouter, Depends

from .. import db
from .auth import ApiError, require

router = APIRouter(prefix="/api")

DEFAULT_COST_PER_KM = 28.0
NEAR_KM = 60                      # a driver based this close to the lot is "local"
SHOW_DRIVERS = 4


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 2 * 6371.0088 * math.asin(math.sqrt(a))


def _text(body: dict, key: str, limit: int = 80) -> str:
    value = " ".join(str(body.get(key) or "").split())
    if not value or len(value) > limit:
        raise ApiError(422, "BAD_VALUE", message=f"Check {key.replace('_', ' ')}.")
    return value


def _number(body: dict, key: str, low: float, high: float) -> float:
    try:
        value = float(body.get(key))
    except (TypeError, ValueError):
        value = math.nan
    if not low <= value <= high:                  # also refuses NaN
        raise ApiError(422, "BAD_VALUE", message=f"Check {key.replace('_', ' ')}.")
    return value


def _uuid(value) -> str:
    try:
        return str(uuid.UUID(str(value)))
    except ValueError:
        raise ApiError(404, "NOT_FOUND")


async def _settings(buyer_id: str) -> dict:
    r = await db.pool.fetchrow("SELECT * FROM buyer_logistics WHERE buyer_id = $1::uuid", buyer_id)
    if not r:
        return {"configured": False, "warehouse_name": None, "warehouse_lat": None, "warehouse_lng": None,
                "own_cost_per_km": DEFAULT_COST_PER_KM}
    return {"configured": True, "warehouse_name": r["warehouse_name"], "warehouse_lat": r["warehouse_lat"],
            "warehouse_lng": r["warehouse_lng"], "own_cost_per_km": float(r["own_cost_per_km"])}


@router.get("/buyer/logistics")
async def get_settings(who: dict = Depends(require("buyer"))):
    return await _settings(who["sub"])


@router.post("/buyer/logistics")
async def save_settings(body: dict, who: dict = Depends(require("buyer"))):
    if who["role"] == "admin":
        raise ApiError(403, "FORBIDDEN")
    await db.pool.execute("""INSERT INTO buyer_logistics (buyer_id, warehouse_name, warehouse_lat, warehouse_lng, own_cost_per_km)
        VALUES ($1::uuid, $2, $3, $4, $5)
        ON CONFLICT (buyer_id) DO UPDATE SET warehouse_name = $2, warehouse_lat = $3, warehouse_lng = $4, own_cost_per_km = $5,
            updated_at = now()""",
                          who["sub"], _text(body, "warehouse_name"), _number(body, "warehouse_lat", -90, 90),
                          _number(body, "warehouse_lng", -180, 180), _number(body, "own_cost_per_km", 1, 1000))
    return await _settings(who["sub"])


def _driver(r) -> dict:
    return {"id": str(r["id"]), "name": r["name"], "phone": r["phone"], "vehicle_type": r["vehicle_type"],
            "capacity_quintals": float(r["capacity_quintals"]), "base_district": r["base_district"], "lat": r["lat"],
            "lng": r["lng"], "rate_per_km": float(r["rate_per_km"]), "fpo_verified": r["fpo_verified"],
            "is_available": r["is_available"]}


@router.get("/drivers")
async def drivers(district: str | None = None, _: dict = Depends(require("buyer", "fpo_manager", "admin"))):
    name = re.sub(r"^[A-Z]{2}-", "", district).replace("_", " ") if district else None     # 'KA-MANDYA' or 'Mandya'
    rows = await db.pool.fetch("""SELECT * FROM local_drivers WHERE ($1::text IS NULL OR lower(base_district) = lower($1))
                                  ORDER BY base_district, rate_per_km""", name)
    return {"drivers": [_driver(r) for r in rows]}


@router.post("/drivers")
async def save_driver(body: dict, _: dict = Depends(require("fpo_manager", "admin"))):
    """With an id, change what is sent (usually the rate). Without one, add a driver."""
    if body.get("id"):
        rate = _number(body, "rate_per_km", 1, 1000) if body.get("rate_per_km") is not None else None
        flags = [body.get(k) if isinstance(body.get(k), bool) else None for k in ("fpo_verified", "is_available")]
        r = await db.pool.fetchrow("""UPDATE local_drivers SET rate_per_km = COALESCE($2, rate_per_km),
            fpo_verified = COALESCE($3, fpo_verified), is_available = COALESCE($4, is_available), updated_at = now()
            WHERE id = $1::uuid RETURNING *""", _uuid(body["id"]), rate, *flags)
        if not r:
            raise ApiError(404, "NOT_FOUND")
        return _driver(r)
    phone = _text(body, "phone", 16)
    if not re.fullmatch(r"\+?\d{10,13}", phone):
        raise ApiError(422, "BAD_VALUE", message="Check the phone number.")
    r = await db.pool.fetchrow("""INSERT INTO local_drivers (name, phone, vehicle_type, capacity_quintals, base_district, lat, lng,
            rate_per_km, fpo_verified, is_available) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (phone) DO NOTHING RETURNING *""",
        _text(body, "name"), phone, _text(body, "vehicle_type", 40), _number(body, "capacity_quintals", 1, 1000),
        _text(body, "base_district", 40), _number(body, "lat", -90, 90), _number(body, "lng", -180, 180),
        _number(body, "rate_per_km", 1, 1000), body.get("fpo_verified") is True, body.get("is_available") is not False)
    if not r:
        raise ApiError(409, "PHONE_TAKEN", message="A driver with this phone number is already listed.")
    return _driver(r)


async def _lot(cid: str):
    r = await db.pool.fetchrow("""SELECT c.total_qtl, cp.name, ds.name AS district, ST_Y(cp.geog::geometry) AS lat,
               ST_X(cp.geog::geometry) AS lng
        FROM clusters c JOIN collection_points cp ON cp.id = c.collection_point_id
        JOIN districts ds ON ds.code = cp.district_code WHERE c.id = $1::uuid""", _uuid(cid))
    if not r:
        raise ApiError(404, "NOT_FOUND")
    return r


@router.get("/clusters/{cid}/transport")
async def transport(cid: str, who: dict = Depends(require("buyer"))):
    """Distance from the buyer's warehouse to the lot, own-fleet freight, and local drivers near the lot, per trip."""
    lot, s = await _lot(cid), await _settings(who["sub"])
    out = {"origin": {"name": lot["name"], "district": lot["district"], "lat": lot["lat"], "lng": lot["lng"]},
           "warehouse": s, "qty_qtl": float(lot["total_qtl"]), "distance_km": None, "own_cost": None, "drivers": [],
           "requested_driver_id": None}
    if not s["configured"]:
        return out
    km = round(haversine_km(s["warehouse_lat"], s["warehouse_lng"], lot["lat"], lot["lng"]))
    own = round(km * s["own_cost_per_km"])
    near = []
    for r in await db.pool.fetch("SELECT * FROM local_drivers WHERE fpo_verified AND is_available"):
        away = haversine_km(r["lat"], r["lng"], lot["lat"], lot["lng"])
        if away <= NEAR_KM:
            d = _driver(r)
            cost = round(km * d["rate_per_km"])
            near.append({**d, "distance_to_lot_km": round(away), "cost": cost, "savings": own - cost,
                         "trips": max(1, math.ceil(float(lot["total_qtl"]) / d["capacity_quintals"] - 1e-9))})
    near.sort(key=lambda d: (d["trips"], d["rate_per_km"], d["distance_to_lot_km"]))     # fewest trips first, then cheapest
    asked = await db.pool.fetchval("SELECT driver_id::text FROM driver_requests WHERE cluster_id = $1::uuid AND buyer_id = $2::uuid",
                                   _uuid(cid), who["sub"])
    return {**out, "distance_km": km, "own_cost": own, "drivers": near[:SHOW_DRIVERS], "requested_driver_id": asked}


@router.post("/clusters/{cid}/driver")
async def request_driver(cid: str, body: dict, who: dict = Depends(require("buyer"))):
    """Record which driver the buyer wants for this lot. Nobody is called or messaged: the buyer rings the driver."""
    if who["role"] == "admin":
        raise ApiError(403, "FORBIDDEN")
    lot, s = await _lot(cid), await _settings(who["sub"])
    if not s["configured"]:
        raise ApiError(409, "NO_WAREHOUSE", message="Set your warehouse first.")
    d = await db.pool.fetchrow("SELECT * FROM local_drivers WHERE id = $1::uuid AND fpo_verified AND is_available",
                               _uuid(body.get("driver_id")))
    if not d:
        raise ApiError(404, "NOT_FOUND", message="That driver is not available.")
    km = round(haversine_km(s["warehouse_lat"], s["warehouse_lng"], lot["lat"], lot["lng"]))
    await db.pool.execute("""INSERT INTO driver_requests (cluster_id, buyer_id, driver_id, distance_km, rate_per_km)
        VALUES ($1::uuid, $2::uuid, $3, $4, $5) ON CONFLICT (cluster_id, buyer_id)
        DO UPDATE SET driver_id = $3, distance_km = $4, rate_per_km = $5, created_at = now()""",
                          _uuid(cid), who["sub"], d["id"], km, d["rate_per_km"])
    return {"ok": True, "driver_id": str(d["id"]), "name": d["name"], "phone": d["phone"]}
