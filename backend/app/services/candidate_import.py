"""Imports researched nominations from data/candidates/<list_key>.json. Idempotent.

Matches an existing place by name (case-insensitive) within the list's category, else creates it as a
public-source, unscored place. Never selects anything: selection only follows from assessments."""
import json
import logging
from datetime import date, datetime, timezone
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Category, ListEntry, Place, QualityPassport
from app.models.enums import InfoStatus, SourceKind
from app.quality.checklists import LISTS

log = logging.getLogger(__name__)
DIR = Path(__file__).resolve().parents[2] / "data" / "candidates"


def import_candidates(db: Session, directory: Path = DIR) -> dict:
    from app.api.admin import get_or_create_source, slugify, unique_slug  # avoid import cycle
    result = {"entries_added": 0, "places_created": 0, "skipped": 0}
    if not directory.exists():
        return result
    cats = {c.slug: c for c in db.scalars(select(Category))}
    for key, meta in LISTS.items():
        path = directory / f"{key}.json"
        if not path.exists() or meta["category"] not in cats:
            continue
        cat = cats[meta["category"]]
        for r in json.loads(path.read_text()):
            name = (r.get("name") or "").strip()
            if not name or not r.get("source_url") or not r.get("nomination_reason"):
                result["skipped"] += 1
                continue
            place = db.scalar(select(Place).where(func.lower(Place.name) == name.lower(),
                                                  Place.category_id == cat.id))
            if place is None:
                src = get_or_create_source(db, r.get("source_name") or r["source_url"], r["source_url"],
                                           SourceKind.public_web)
                place = Place(name=name[:300], slug=unique_slug(db, slugify(f"{name}-helsingborg")),
                              category_id=cat.id, subtype=r.get("subtype") or meta["subtypes"][0],
                              city=r.get("city") or "Helsingborg", street_address=r.get("street_address"),
                              postal_code=r.get("postal_code"), phone=(r.get("phone") or None),
                              website=r.get("website"), org_number=r.get("org_number"), data_source_id=src.id,
                              info_status=InfoStatus.public_source, is_published=True,
                              collected_at=datetime.fromisoformat(r.get("collected_at") or date.today().isoformat())
                              .replace(tzinfo=timezone.utc))
                if r.get("lat") is not None and r.get("lng") is not None:
                    place.location = f"SRID=4326;POINT({r['lng']} {r['lat']})"
                db.add(place)
                db.flush()
                db.add(QualityPassport(place_id=place.id))
                result["places_created"] += 1
            elif not place.subtype and r.get("subtype"):
                place.subtype = r["subtype"]
            if db.scalar(select(ListEntry.id).where(ListEntry.list_key == key, ListEntry.place_id == place.id)):
                continue
            signals = [{"label": str(s.get("label"))[:300], "url": s.get("url")} for s in (r.get("signals") or [])
                       if s.get("label") and s.get("url")]
            db.add(ListEntry(list_key=key, place_id=place.id, nomination_reason=r["nomination_reason"][:2000],
                             signals=signals))
            result["entries_added"] += 1
    db.commit()
    log.info("candidate import: %s", result)
    return result
