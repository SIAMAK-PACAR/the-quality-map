"""Import real businesses from OpenStreetMap (ODbL) for the MVP categories.

Every record keeps its OSM URL as source, is marked `public_source`, and gets NO score.
Idempotent: matched on `external_ref` ("osm:node/123"); existing rows only get their public fields refreshed.
"""
import logging
import time
from datetime import datetime, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Category, Place, QualityPassport
from app.models.enums import InfoStatus, SourceKind

log = logging.getLogger(__name__)
OVERPASS_MIRRORS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
)
# Helsingborg urban area (south, west, north, east)
BBOX = (55.98, 12.64, 56.13, 12.82)
FILTERS = {
    "automotive": ['["shop"="car_repair"]', '["craft"="car_repair"]', '["shop"="tyres"]', '["amenity"="car_wash"]'],
    "beauty": ['["shop"="hairdresser"]', '["shop"="beauty"]'],
    "restaurants": ['["amenity"="restaurant"]', '["amenity"="cafe"]'],
    "hotels": ['["tourism"="hotel"]', '["tourism"="hostel"]', '["tourism"="guest_house"]', '["tourism"="motel"]'],
}
CLOSED_KEYS = ("disused:shop", "disused:amenity", "was:shop", "was:amenity", "abandoned:amenity")


def build_query() -> str:
    bbox = ",".join(str(x) for x in BBOX)
    parts = "".join(f"nwr{f}[name]({bbox});" for fs in FILTERS.values() for f in fs)
    return f"[out:json][timeout:90];({parts});out center tags;"


def category_of(tags: dict) -> str | None:
    if tags.get("shop") in ("car_repair", "tyres") or tags.get("craft") == "car_repair" \
            or tags.get("amenity") == "car_wash":
        return "automotive"
    if tags.get("shop") in ("hairdresser", "beauty"):
        return "beauty"
    if tags.get("amenity") in ("restaurant", "cafe"):
        return "restaurants"
    if tags.get("tourism") in ("hotel", "hostel", "guest_house", "motel"):
        return "hotels"
    return None


def subtype_of(tags: dict) -> str | None:
    if tags.get("amenity") in ("restaurant", "cafe", "car_wash"):
        return tags["amenity"]
    if tags.get("shop") in ("car_repair", "tyres", "hairdresser", "beauty"):
        return tags["shop"]
    if tags.get("craft") == "car_repair":
        return "car_repair"
    if tags.get("tourism") in ("hotel", "hostel", "guest_house", "motel"):
        return tags["tourism"]
    return None


def parse_element(el: dict) -> dict | None:
    tags = el.get("tags") or {}
    name = (tags.get("name") or "").strip()
    cat = category_of(tags)
    if not name or not cat or any(k in tags for k in CLOSED_KEYS):
        return None
    lat = el.get("lat") or (el.get("center") or {}).get("lat")
    lng = el.get("lon") or (el.get("center") or {}).get("lon")
    street = " ".join(x for x in (tags.get("addr:street"), tags.get("addr:housenumber")) if x) or None
    website = tags.get("website") or tags.get("contact:website")
    if website and not website.startswith(("http://", "https://")):
        website = "https://" + website
    return {
        "ref": f"osm:{el['type']}/{el['id']}",
        "url": f"https://www.openstreetmap.org/{el['type']}/{el['id']}",
        "name": name[:300], "category": cat, "subtype": subtype_of(tags), "lat": lat, "lng": lng, "street": street,
        "postcode": tags.get("addr:postcode"), "city": tags.get("addr:city") or "Helsingborg",
        "phone": (tags.get("phone") or tags.get("contact:phone") or "")[:40] or None,
        "website": (website or "")[:500] or None,
    }


def fetch_elements(client: httpx.Client) -> list[dict]:
    errors = []
    for attempt in range(2):
        for url in OVERPASS_MIRRORS:
            try:
                resp = client.post(url, data={"data": build_query()})
                resp.raise_for_status()
                data = resp.json()
                if data.get("elements"):
                    return data["elements"]
                errors.append(f"{url}: empty")
            except (httpx.HTTPError, ValueError) as exc:
                errors.append(f"{url}: {exc.__class__.__name__}")
        time.sleep(5 * (attempt + 1))
    raise RuntimeError("all Overpass mirrors failed: " + "; ".join(errors[-4:]))


def import_osm(db: Session, elements: list[dict] | None = None, client: httpx.Client | None = None) -> dict:
    from app.api.admin import get_or_create_source, slugify, unique_slug  # avoid import cycle
    if elements is None:
        client = client or httpx.Client(timeout=120, headers={"User-Agent": "TheQualityMap/1.0 (data import)"})
        elements = fetch_elements(client)
    cats = {c.slug: c for c in db.scalars(select(Category))}
    src = get_or_create_source(db, "OpenStreetMap", "https://www.openstreetmap.org/copyright", SourceKind.public_web)
    now = datetime.now(timezone.utc)
    added = updated = skipped = 0
    for el in elements:
        rec = parse_element(el)
        if rec is None or rec["category"] not in cats:
            skipped += 1
            continue
        place = db.scalar(select(Place).where(Place.external_ref == rec["ref"]))
        if place is None:
            place = Place(external_ref=rec["ref"], slug=unique_slug(db, slugify(f"{rec['name']}-{rec['city']}")),
                          info_status=InfoStatus.public_source, is_published=True, data_source_id=src.id,
                          category_id=cats[rec["category"]].id, name=rec["name"], city=rec["city"])
            db.add(place)
            added += 1
        else:
            updated += 1
        if place.info_status in (InfoStatus.public_source, InfoStatus.unverified, InfoStatus.outdated):
            place.name, place.city = rec["name"], rec["city"]
            place.street_address, place.postal_code = rec["street"], rec["postcode"]
            place.phone, place.website = rec["phone"], rec["website"]
            place.notes_internal = rec["url"]
        place.subtype = rec["subtype"]
        place.collected_at = now
        if rec["lat"] is not None and rec["lng"] is not None:
            place.location = f"SRID=4326;POINT({rec['lng']} {rec['lat']})"
        db.flush()
        if added and place.passport is None:
            db.add(QualityPassport(place_id=place.id))
    db.commit()
    result = {"added": added, "updated": updated, "skipped": skipped}
    log.info("osm import: %s", result)
    return result
