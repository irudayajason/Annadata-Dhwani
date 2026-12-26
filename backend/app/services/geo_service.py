"""Places and road routes from free OpenStreetMap services: Photon (Nominatim as backup) and OSRM. No API keys.

Only place names and coordinates typed or chosen by a signed-in user are sent out, never farmer data. Answers are kept for
24 hours in Valkey, or in this process when Valkey is down, because the public servers limit how often they may be asked.
"""
import asyncio
import json
import logging
import math
import re
import time
from collections import OrderedDict

import httpx

from .. import cache

log = logging.getLogger("geo")

HEADERS = {"User-Agent": "AnnadataDhwani/1.0"}
PHOTON = "https://photon.komoot.io"
NOMINATIM = "https://nominatim.openstreetmap.org"
OSRM = ("https://router.project-osrm.org/route/v1/driving", "https://routing.openstreetmap.de/routed-car/route/v1/driving")
TIMEOUT_S = 5.0                   # road routes
PLACE_TIMEOUT_S = 3.0             # someone is typing: move on to the backup sooner
REST_S = 60                       # a service that did not answer is left alone this long
TTL_S = 86400
FALLBACK_TTL_S = 60               # an estimate is replaced by the real road distance as soon as a router answers again
ROAD_FACTOR = 1.32                # straight line to road, for when no router can be reached
MEMORY_MAX = 500

# Instant answers for common places (coordinates from OpenStreetMap): name, district, lat, lng, other spellings
PLACES = [
    ("Yeshwanthpur APMC Yard, Bengaluru", "Bengaluru Urban", 13.0160, 77.5451, "yeshwantpur yeshwanthapura yeswanthpur rmc yard bangalore"),
    ("Bengaluru", "Bengaluru Urban", 12.9716, 77.5946, "bangalore"),
    ("Mysuru", "Mysuru", 12.3041, 76.6530, "mysore"),
    ("Bandipalya APMC Yard, Mysuru", "Mysuru", 12.2571, 76.6623, "mysuru apmc mysore apmc bandipalya"),
    ("Mandya", "Mandya", 12.5239, 76.8962, ""),
    ("Keregodu", "Mandya", 12.6368, 76.9144, "keragodu karekudu kerekodu"),
    ("Hosahalli", "Mandya", 12.5536, 76.8712, ""),
    ("Maddur", "Mandya", 12.5849, 77.0449, "madduru"),
    ("Malavalli", "Mandya", 12.3864, 77.0589, ""),
    ("Srirangapatna", "Mandya", 12.4226, 76.6849, "srirangapattana"),
    ("Pandavapura", "Mandya", 12.5011, 76.6732, ""),
    ("Nagamangala", "Mandya", 12.8196, 76.7542, ""),
    ("K.R. Pete", "Mandya", 12.6543, 76.4851, "krishnarajpet krishnarajapete kr pet"),
    ("Hunsur", "Mysuru", 12.3035, 76.2928, "hunasuru"),
    ("Nanjangud", "Mysuru", 12.1221, 76.6843, "nanjanagudu"),
    ("Tumakuru", "Tumakuru", 13.3379, 77.1173, "tumkur"),
    ("Kunigal", "Tumakuru", 13.0260, 77.0223, ""),
    ("Hassan", "Hassan", 13.0033, 76.1004, "hasana"),
    ("Hubballi", "Dharwad", 15.3518, 75.1380, "hubli"),
    ("Doddaballapura", "Bengaluru Rural", 13.2930, 77.5431, "doddaballapur"),
    ("Nelamangala", "Bengaluru Rural", 13.0980, 77.3946, ""),
    ("Ramanagara", "Ramanagara", 12.7217, 77.2812, "ramanagar"),
    ("Bidadi", "Ramanagara", 12.7989, 77.3870, ""),
    ("Channapatna", "Ramanagara", 12.6594, 77.2039, "channapattana"),
    ("Davanagere", "Davanagere", 14.4644, 75.9218, "davangere"),
    ("Shivamogga", "Shivamogga", 13.9326, 75.5750, "shimoga"),
    ("Mangaluru", "Dakshina Kannada", 12.8698, 74.8430, "mangalore"),
    ("Kolar", "Kolar", 13.1367, 78.1292, ""),
    ("Chamarajanagar", "Chamarajanagar", 11.9236, 76.9398, "chamarajanagara"),
]

_memory: OrderedDict[str, tuple[float, str]] = OrderedDict()
_resting: dict[str, float] = {}
_polite = asyncio.Semaphore(2)    # at most two outside requests at a time


class GeoDown(Exception):
    """No place service answered."""


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 2 * 6371.0088 * math.asin(math.sqrt(a))


# ---- cache -----------------------------------------------------------------

async def _cached(key: str):
    try:
        raw = await cache.redis.get(key)
    except Exception:                                  # Valkey down or not connected: use this process's copy
        until, raw = _memory.get(key, (0, None))
        if until < time.monotonic():
            raw = None
    return json.loads(raw) if raw else None


async def _keep(key: str, value, ttl: int = TTL_S) -> None:
    raw = json.dumps(value)
    try:
        await cache.redis.set(key, raw, ex=ttl)
    except Exception:
        _memory[key] = (time.monotonic() + ttl, raw)
        _memory.move_to_end(key)
        while len(_memory) > MEMORY_MAX:
            _memory.popitem(last=False)


async def _fetch(url: str, params: dict):
    """One GET. Tests replace this. Errors are logged by type only: the address holds a place or a location."""
    wait = TIMEOUT_S if "/route/" in url else PLACE_TIMEOUT_S
    async with _polite, httpx.AsyncClient(headers=HEADERS, timeout=wait) as client:
        r = await client.get(url, params=params)
        r.raise_for_status()
        return r.json()


async def _ask(url: str, params: dict):
    """_fetch, but a service that is down or refusing requests is skipped for a minute, so nobody waits for it again."""
    host = url.split("/")[2]
    if _resting.get(host, 0) > time.monotonic():
        raise GeoDown(host)
    try:
        return await _fetch(url, params)
    except httpx.HTTPError as e:
        if not isinstance(e, httpx.HTTPStatusError) or e.response.status_code == 429 or e.response.status_code >= 500:
            _resting[host] = time.monotonic() + REST_S
        raise


# ---- places ----------------------------------------------------------------

def _place(name, parts, district, state, lat, lng) -> dict:
    seen, address = set(), []
    for p in [name, *parts, district, state]:
        if p and p.lower() not in seen:
            seen.add(p.lower())
            address.append(p)
    label = address[0] if address else f"{lat:.4f}, {lng:.4f}"
    return {"label": label, "address": ", ".join(address) or label, "district": district or "", "state": state or "",
            "lat": round(float(lat), 6), "lng": round(float(lng), 6)}


def _from_photon(data: dict) -> list[dict]:
    out = []
    for f in data.get("features") or []:
        p, (lng, lat) = f.get("properties") or {}, f["geometry"]["coordinates"][:2]
        if p.get("countrycode", "IN") != "IN":
            continue
        out.append(_place(p.get("name") or p.get("street"), [p.get("street"), p.get("locality"), p.get("district"), p.get("city")],
                          p.get("county"), p.get("state"), lat, lng))
    return out


def _from_nominatim(rows: list) -> list[dict]:
    out = []
    for r in rows:
        a = r.get("address") or {}
        out.append(_place(r.get("name") or (r.get("display_name") or "").split(",")[0],
                          [a.get("suburb"), a.get("village") or a.get("town") or a.get("city")],
                          a.get("state_district") or a.get("county"), a.get("state"), r["lat"], r["lon"]))
    return out


def village_of(point: str) -> str:
    """'Keregodu FPO yard' -> 'Keregodu'."""
    return re.sub(r"\s+(FPO\s+)?(yard|point)$", "", point.strip(), flags=re.I)


def seed_places(query: str) -> list[dict]:
    """Built-in places whose name or other spelling contains every word typed."""
    q = query.lower().replace(",", " ")
    hits = [p for p in PLACES if q.split() and all(w in f"{p[0]} {p[1]} {p[4]}".lower() for w in q.split())]
    hits.sort(key=lambda p: not p[0].lower().startswith(q.strip()))         # the town itself before places in its district
    return [_place(name, [], district, "Karnataka", lat, lng) for name, district, lat, lng, _ in hits]


async def search(query: str) -> list[dict]:
    q = " ".join(query.split())[:80]
    if len(q) < 3:
        return []
    key = "geo:search:" + q.lower()
    known = seed_places(q)
    found = await _cached(key)
    if found is None:
        try:
            found = _from_photon(await _ask(PHOTON + "/api", {"q": q, "lat": 12.9716, "lon": 77.5946, "limit": 6}))
        except Exception as e:
            log.warning("place search: Photon failed (%s)", type(e).__name__)
            try:
                found = _from_nominatim(await _ask(NOMINATIM + "/search", {
                    "q": q, "format": "jsonv2", "addressdetails": 1, "limit": 6, "countrycodes": "in"}))
            except Exception as e2:
                log.warning("place search: Nominatim failed (%s)", type(e2).__name__)
                if not known:
                    raise GeoDown from e2
                return known[:6]
        await _keep(key, found)
    out = known[:3]
    for p in found:                                    # leave out what the built-in list already shows
        if all(haversine_km(p["lat"], p["lng"], k["lat"], k["lng"]) > 1 for k in out):
            out.append(p)
    return out[:6]


async def reverse(lat: float, lng: float) -> dict:
    """The place at a map pin. The pin's own coordinates are kept, not the coordinates of the place found."""
    key = f"geo:reverse:{lat:.4f},{lng:.4f}"
    hit = await _cached(key)
    if hit is None:
        try:
            found = _from_photon(await _ask(PHOTON + "/reverse", {"lon": lng, "lat": lat}))
            if not found:
                raise ValueError("nothing here")
        except Exception as e:
            log.warning("reverse lookup: Photon failed (%s)", type(e).__name__)
            try:
                found = _from_nominatim([await _ask(NOMINATIM + "/reverse", {"lat": lat, "lon": lng, "format": "jsonv2", "zoom": 16})])
            except Exception as e2:
                log.warning("reverse lookup: Nominatim failed (%s)", type(e2).__name__)
                near = min(PLACES, key=lambda p: haversine_km(lat, lng, p[2], p[3]))
                if haversine_km(lat, lng, near[2], near[3]) > 15:
                    raise GeoDown from e2
                return {**_place("Near " + near[0], [], near[1], "Karnataka", lat, lng)}
        hit = found[0]
        await _keep(key, hit)
    return {**hit, "lat": round(lat, 6), "lng": round(lng, 6)}


async def resolve_place(name: str, district: str = "") -> tuple[float, float] | None:
    """Coordinates for a lot that only has a village or district name. The district town is the last resort."""
    village = village_of(name)
    hits = seed_places(f"{village} {district}") or seed_places(village)
    if not hits:
        try:
            hits = await search(f"{village} {district} Karnataka")
        except GeoDown:
            pass
    hits = hits or seed_places(district)
    return (hits[0]["lat"], hits[0]["lng"]) if hits else None


# ---- road routes -----------------------------------------------------------

async def get_driving_route(origin_lat: float, origin_lng: float, dest_lat: float, dest_lng: float) -> dict:
    """Real driving distance and time. Only when both routers are out of reach is it estimated, and then it says so."""
    a, b = f"{origin_lng:.4f},{origin_lat:.4f}", f"{dest_lng:.4f},{dest_lat:.4f}"
    key = f"geo:route:{a};{b}"
    if hit := await _cached(key):
        return hit
    for base in OSRM:
        try:
            data = await _ask(f"{base}/{a};{b}", {"overview": "simplified", "geometries": "geojson"})
            if data.get("code") != "Ok":
                raise ValueError(str(data.get("code")))
            r = data["routes"][0]
            route = {"distance_km": round(r["distance"] / 1000, 1), "duration_minutes": round(r["duration"] / 60),
                     "route_geojson": r["geometry"], "distance_source": "osrm_road"}
            await _keep(key, route)
            return route
        except Exception as e:
            log.warning("road route: %s failed (%s)", base.split("/")[2], type(e).__name__)
    km = round(haversine_km(origin_lat, origin_lng, dest_lat, dest_lng) * ROAD_FACTOR, 1)
    route = {"distance_km": km, "duration_minutes": round(km / 45 * 60), "route_geojson": None,      # 45 km/h, a loaded truck
             "distance_source": "estimated_road_fallback"}
    await _keep(key, route, FALLBACK_TTL_S)
    return route
