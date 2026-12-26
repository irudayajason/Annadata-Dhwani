"""Freight sums and the driver a buyer has locked in for a lot. All money here is plain arithmetic on stored rates."""
import math

from .. import db

TRIP_TYPES = ("ONE_WAY", "ROUND_TRIP")


def effective_km(km: float, trip_type: str) -> float:
    return round(km * (2 if trip_type == "ROUND_TRIP" else 1), 1)


def compare(km: float, own_rate: float, qty_qtl: float, driver: dict) -> dict:
    """One driver against the buyer's own fleet for the same distance. A vehicle too small for the lot pays for every trip."""
    own = round(km * own_rate)
    trips = max(1, math.ceil(qty_qtl / driver["capacity_quintals"] - 1e-9))
    total = round(km * driver["rate_per_km"] * trips + driver["loader_fee_flat"])
    return {**driver, "trips": trips, "driver_total_cost": total, "savings_vs_own_fleet": own - total,
            "savings_pct": round((own - total) / own * 100, 1) if own else 0.0}


_SELECTED = """SELECT r.*, d.name, d.phone, d.vehicle_type, d.includes_loaders, d.is_sample FROM driver_requests r
               JOIN local_drivers d ON d.id = r.driver_id"""


def _selection(r) -> dict:
    km = float(r["distance_km"])
    return {"cluster_id": str(r["cluster_id"]), "driver_id": str(r["driver_id"]), "name": r["name"], "phone": r["phone"],
            "vehicle_type": r["vehicle_type"], "includes_loaders": r["includes_loaders"], "is_sample": r["is_sample"],
            "trip_type": r["trip_type"], "trips": r["trips"], "distance_km": km, "distance_source": r["distance_source"],
            "rate_per_km": float(r["rate_per_km"]), "loader_fee": float(r["loader_fee"]),
            # rows saved before quotes existed hold only the distance and rate
            "total_cost": float(r["total_cost"]) if r["total_cost"] is not None else round(km * float(r["rate_per_km"])),
            "own_fleet_cost": None if r["own_fleet_cost"] is None else float(r["own_fleet_cost"]),
            "warehouse_name": r["warehouse_name"]}


async def for_buyer(buyer_id: str) -> dict[str, dict]:
    """Cluster id -> the buyer's chosen driver."""
    return {str(r["cluster_id"]): _selection(r)
            for r in await db.pool.fetch(_SELECTED + " WHERE r.buyer_id = $1::uuid", buyer_id)}


async def for_fpo_deals(fpo_id: str) -> dict[str, dict]:
    """Deal id -> the winning buyer's chosen driver. Choices of buyers without a deal stay private to them."""
    rows = await db.pool.fetch("""SELECT dl.id::text AS deal_id, s.* FROM deals dl JOIN clusters c ON c.id = dl.cluster_id
        JOIN collection_points cp ON cp.id = c.collection_point_id JOIN (""" + _SELECTED + """) s
          ON s.cluster_id = dl.cluster_id AND s.buyer_id = dl.buyer_id
        WHERE cp.fpo_id = $1::uuid AND dl.status <> 'CANCELLED'""", fpo_id)
    return {r["deal_id"]: _selection(r) for r in rows}
