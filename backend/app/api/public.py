import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from geoalchemy2 import Geography
from geoalchemy2.functions import ST_Distance, ST_DWithin, ST_MakePoint, ST_SetSRID
from sqlalchemy import cast, or_, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Category, Place, PQIScore, PQIScoreHistory, QualityPassport, Review, Verification
from app.models.enums import PQITier, ReviewStatus
from app.quality.types import Methodology
from app.schemas.places import CategoryOut, PlaceDetail, PlaceSummary, ReviewOut
from app.schemas.quality import HistoryOut, PassportItemOut, QualityOut, VerificationOut
from app.services.assessment import methodology_for
from app.services.places import detail, quality_out, summaries

router = APIRouter()
TIER_ORDER = [PQITier.elite, PQITier.premium, PQITier.approved]


def published_place(db: Session, place_id: uuid.UUID) -> Place:
    place = db.get(Place, place_id)
    if place is None or not place.is_published:
        raise HTTPException(404, "place not found")
    return place


def review_out(r: Review, admin: bool = False) -> ReviewOut:
    return ReviewOut(id=r.id, rating=r.rating, dimension_ratings=r.dimension_ratings, body=r.body,
                     experience_date=r.experience_date, is_verified_experience=r.is_verified_experience,
                     business_response=r.business_response, created_at=r.created_at,
                     author_name=(r.author.display_name if r.author else None),
                     **({"status": r.status, "place_id": r.place_id, "place_name": r.place.name,
                         "authenticity_score": r.authenticity_score} if admin else {}))


def place_query(q: str | None, category: str | None, min_tier: PQITier | None):
    stmt = select(Place).outerjoin(PQIScore, (PQIScore.place_id == Place.id) & PQIScore.is_current)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Place.name.ilike(like), Place.street_address.ilike(like), Place.city.ilike(like)))
    if category:
        stmt = stmt.join(Category, Category.id == Place.category_id).where(Category.slug == category)
    if min_tier in TIER_ORDER:
        stmt = stmt.where(PQIScore.tier.in_(TIER_ORDER[: TIER_ORDER.index(min_tier) + 1]))
    return stmt


@router.get("/categories", response_model=list[CategoryOut], tags=["search"])
def categories(db: Session = Depends(get_db)):
    return db.scalars(select(Category).where(Category.is_active).order_by(Category.slug)).all()


@router.get("/methodology", tags=["transparency"])
def methodology(category: str | None = None, db: Session = Depends(get_db)) -> dict:
    m = Methodology()
    if category:
        cat = db.scalar(select(Category).where(Category.slug == category))
        if cat is None:
            raise HTTPException(404, "category not found")
        m = methodology_for(cat)
    return {"version": m.version, "weights": {d.value: w for d, w in m.weights.items()},
            "min_weight_coverage": m.min_weight_coverage, "min_evidence_items": m.min_evidence_items,
            "tiers": {"elite": "90-100", "premium": "80-89", "approved": "70-79",
                      "not_eligible": "<70", "insufficient_evidence": "no score assigned"}}


@router.get("/places", response_model=list[PlaceSummary], tags=["search"])
def search_places(
    q: str | None = Query(None, max_length=200), category: str | None = None, min_tier: PQITier | None = None,
    lat: float | None = Query(None, ge=-90, le=90), lng: float | None = Query(None, ge=-180, le=180),
    radius_m: int = Query(5000, ge=100, le=100_000), limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0), db: Session = Depends(get_db),
):
    stmt = place_query(q, category, min_tier).where(Place.is_published)
    distances = None
    if lat is not None and lng is not None:
        point = cast(ST_SetSRID(ST_MakePoint(lng, lat), 4326), Geography)
        dist = ST_Distance(Place.location, point)
        rows = db.execute(stmt.add_columns(dist).where(ST_DWithin(Place.location, point, radius_m))
                          .order_by(dist).limit(limit).offset(offset)).all()
        places = [r[0] for r in rows]
        distances = {r[0].id: r[1] for r in rows}
    else:
        places = list(db.scalars(stmt.order_by(PQIScore.score.desc().nulls_last(), Place.name)
                                 .limit(limit).offset(offset)))
    return summaries(db, places, distances)


@router.get("/places/compare", response_model=list[PlaceDetail], tags=["search"])
def compare(ids: str = Query(..., description="2-4 comma separated ids"), db: Session = Depends(get_db)):
    try:
        uuids = [uuid.UUID(x) for x in ids.split(",") if x.strip()]
    except ValueError:
        raise HTTPException(422, "invalid id")
    if not 2 <= len(uuids) <= 4:
        raise HTTPException(422, "compare 2 to 4 places")
    return [detail(db, published_place(db, i)) for i in uuids]


@router.get("/places/{place_id}", response_model=PlaceDetail, tags=["places"])
def get_place(place_id: uuid.UUID, db: Session = Depends(get_db)):
    return detail(db, published_place(db, place_id))


@router.get("/places/{place_id}/quality", response_model=QualityOut, tags=["quality"])
def place_quality(place_id: uuid.UUID, db: Session = Depends(get_db)):
    published_place(db, place_id)
    return quality_out(db, place_id)


@router.get("/places/{place_id}/quality/history", response_model=list[HistoryOut], tags=["quality"])
def quality_history(place_id: uuid.UUID, db: Session = Depends(get_db)):
    published_place(db, place_id)
    return db.scalars(select(PQIScoreHistory).where(PQIScoreHistory.place_id == place_id)
                      .order_by(PQIScoreHistory.changed_at.desc())).all()


@router.get("/places/{place_id}/passport", response_model=list[PassportItemOut], tags=["quality"])
def passport(place_id: uuid.UUID, db: Session = Depends(get_db)):
    published_place(db, place_id)
    p = db.scalar(select(QualityPassport).where(QualityPassport.place_id == place_id))
    return p.items if p else []


@router.get("/places/{place_id}/verifications", response_model=list[VerificationOut], tags=["quality"])
def verifications(place_id: uuid.UUID, db: Session = Depends(get_db)):
    published_place(db, place_id)
    return db.scalars(select(Verification).where(Verification.place_id == place_id)).all()


@router.get("/places/{place_id}/reviews", response_model=list[ReviewOut], tags=["reviews"])
def reviews(place_id: uuid.UUID, db: Session = Depends(get_db)):
    published_place(db, place_id)
    rs = db.scalars(select(Review).where(Review.place_id == place_id, Review.status == ReviewStatus.published)
                    .order_by(Review.created_at.desc()).limit(100)).all()
    return [review_out(r) for r in rs]
