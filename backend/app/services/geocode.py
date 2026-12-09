"""Fill missing coordinates for places that have a street address, using OpenStreetMap Nominatim.

Follows the Nominatim usage policy: identifying User-Agent, max 1 request/second, results cached in our DB
(we only ask once per place). Runs in a background thread after startup; never blocks the API."""
import logging
import threading
import time

import httpx
from sqlalchemy import select

from app.db.session import SessionLocal
from app.models import Place

log = logging.getLogger(__name__)
URL = "https://nominatim.openstreetmap.org/search"
# Helsingborg municipality bounding box (lon_min, lat_max, lon_max, lat_min) for Nominatim's viewbox
VIEWBOX = "12.55,56.20,12.95,55.95"


def geocode_one(client: httpx.Client, street: str, postal: str | None, city: str) -> tuple[float, float] | None:
    q = ", ".join(x for x in (street, postal, city, "Sweden") if x)
    r = client.get(URL, params={"q": q, "format": "json", "limit": 1, "countrycodes": "se",
                                "viewbox": VIEWBOX, "bounded": 1})
    r.raise_for_status()
    hits = r.json()
    if not hits:
        return None
    return float(hits[0]["lat"]), float(hits[0]["lon"])


def geocode_missing(limit: int = 300) -> dict:
    done = failed = 0
    with SessionLocal() as db, httpx.Client(timeout=20, headers={
            "User-Agent": "TheQualityMap/1.0 (Helsingborg quality guide; geocoding of public business addresses)"}) as client:
        places = db.scalars(select(Place).where(Place.location.is_(None), Place.street_address.is_not(None),
                                                Place.notes_internal.is_distinct_from("geocode:not_found"))
                            .limit(limit)).all()
        for p in places:
            try:
                hit = geocode_one(client, p.street_address, p.postal_code, p.city)
            except httpx.HTTPError as exc:
                log.warning("geocode stopped: %s", exc)
                break
            if hit:
                p.location = f"SRID=4326;POINT({hit[1]} {hit[0]})"
                done += 1
            else:
                p.notes_internal = "geocode:not_found"
                failed += 1
            db.commit()
            time.sleep(1.1)  # Nominatim policy: max 1 request per second
    result = {"geocoded": done, "not_found": failed}
    log.info("geocode: %s", result)
    return result


def start_background() -> None:
    threading.Thread(target=lambda: _safe(), name="geocode", daemon=True).start()


def _safe() -> None:
    try:
        print("geocode:", geocode_missing(), flush=True)
    except Exception as exc:  # never crash the API
        print("geocode failed:", exc, flush=True)
