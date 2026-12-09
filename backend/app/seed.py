"""Idempotent seed: MVP categories, and (optionally) real businesses from data/helsingborg_seed.json.

Every imported business is marked `public_source` with its source URL, published WITHOUT any score:
scores only appear after real evidence is collected and an assessment runs.
"""
import json
import os
import sys
from datetime import date, datetime, timezone
from pathlib import Path

from sqlalchemy import select

from app.api.admin import get_or_create_source, slugify, unique_slug
from app.db.session import SessionLocal
from app.models import Category, Place, QualityPassport
from app.models.enums import InfoStatus, SourceKind

CATEGORIES = {
    "automotive": {"sv": "Bilverkstäder", "en": "Automotive workshops"},
    "beauty": {"sv": "Frisörer & skönhet", "en": "Barbers & beauty"},
    "restaurants": {"sv": "Restauranger & kaféer", "en": "Restaurants & cafés"},
    "hotels": {"sv": "Hotell & boende", "en": "Hotels & accommodation"},
    "dental": {"sv": "Tandvård", "en": "Dental care"},
}


def seed_categories(db) -> dict[str, Category]:
    out = {}
    for slug, names in CATEGORIES.items():
        cat = db.scalar(select(Category).where(Category.slug == slug))
        if cat is None:
            cat = Category(slug=slug, name_i18n=names, is_active=True)
            db.add(cat)
        out[slug] = cat
    db.flush()
    return out


def import_places(db, cats: dict[str, Category], path: Path) -> int:
    rows = json.loads(path.read_text())
    added = 0
    for r in rows:
        if not r.get("name") or not r.get("source_url") or r.get("category_slug") not in cats:
            continue  # never import a record without a source
        exists = db.scalar(select(Place).where(Place.name == r["name"], Place.street_address == r.get("street_address")))
        if exists:
            continue
        src = get_or_create_source(db, r["source_name"] or r["source_url"], r["source_url"], SourceKind.public_web)
        collected = r.get("collected_at") or date.today().isoformat()
        p = Place(name=r["name"], slug=unique_slug(db, slugify(f"{r['name']}-{r.get('city') or 'helsingborg'}")),
                  category_id=cats[r["category_slug"]].id, city=r.get("city") or "Helsingborg",
                  street_address=r.get("street_address"), postal_code=r.get("postal_code"), phone=r.get("phone"),
                  website=r.get("website"), org_number=r.get("org_number"), data_source_id=src.id,
                  info_status=InfoStatus.public_source,
                  collected_at=datetime.fromisoformat(collected).replace(tzinfo=timezone.utc),
                  is_published=True)
        if r.get("lat") is not None and r.get("lng") is not None:
            p.location = f"SRID=4326;POINT({r['lng']} {r['lat']})"
        db.add(p)
        db.flush()
        db.add(QualityPassport(place_id=p.id))
        added += 1
    return added


def main() -> None:
    with SessionLocal() as db:
        cats = seed_categories(db)
        path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "data" / "helsingborg_seed.json"
        added = import_places(db, cats, path) if path.exists() else 0
        db.commit()
        print(f"seed: {len(cats)} categories, {added} new places")
        from app.services.candidate_import import import_candidates
        try:
            print("candidates:", import_candidates(db))
        except Exception as exc:  # never block startup
            db.rollback()
            print("candidate import failed:", exc)
        if os.getenv("QM_IMPORT_OSM_ON_START") == "1":
            from app.services.osm_import import import_osm
            try:
                print("osm import:", import_osm(db))
            except Exception as exc:  # never block startup on an external source
                db.rollback()
                print("osm import failed:", exc)


if __name__ == "__main__":
    main()
