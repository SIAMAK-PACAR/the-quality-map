import re
import unicodedata
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import require_staff
from app.api.public import review_out
from app.db.session import get_db
from app.models import (Appeal, AssessmentRun, AuditLog, BusinessAccount, Category, DataSource, Place, PQIScore,
                        QualityPassportItem, Review, User, Verification)
from app.models.enums import (AppealStatus, AssessmentTrigger, InfoStatus, PassportItemType, ReviewStatus, SourceKind,
                              UserRole, VerificationStatus, VerificationType)
from app.schemas.places import (DecisionIn, ModerateIn, PlaceDetail, PlaceIn, PlacePatch, PlaceSummary, ResolveIn,
                                ReviewOut, VerificationIn)
from app.schemas.quality import AssessmentOut
from app.services.assessment import _passport, run_assessment
from app.services.places import detail, summaries

router = APIRouter(prefix="/admin", tags=["admin"])

PASSPORT_TYPE = {
    VerificationType.business_identity: PassportItemType.business_identity,
    VerificationType.ownership: PassportItemType.ownership,
    VerificationType.service: PassportItemType.confirmed_service,
    VerificationType.qualification: PassportItemType.qualification,
    VerificationType.certification: PassportItemType.certification,
    VerificationType.address: PassportItemType.business_identity,
}


def slugify(text: str) -> str:
    t = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")[:280] or "place"


def unique_slug(db: Session, base: str) -> str:
    slug, n = base, 2
    while db.scalar(select(Place.id).where(Place.slug == slug)):
        slug, n = f"{base}-{n}", n + 1
    return slug


def audit(db: Session, actor: User, action: str, etype: str, eid: uuid.UUID, payload: dict | None = None) -> None:
    db.add(AuditLog(actor_id=actor.id, action=action, entity_type=etype, entity_id=eid, payload=payload))


def get_or_create_source(db: Session, name: str, url: str | None, kind: SourceKind) -> DataSource:
    src = db.scalar(select(DataSource).where(DataSource.name == name))
    if src is None:
        reliability = {SourceKind.official_registry: 0.9, SourceKind.business: 0.5,
                       SourceKind.public_web: 0.6}.get(kind, 0.5)
        src = DataSource(name=name, url=url, kind=kind, reliability=reliability)
        db.add(src)
        db.flush()
    return src


def _apply_fields(db: Session, place: Place, data: dict) -> None:
    if "category_slug" in data and data["category_slug"]:
        cat = db.scalar(select(Category).where(Category.slug == data.pop("category_slug")))
        if cat is None:
            raise HTTPException(422, "unknown category")
        place.category_id = cat.id
    data.pop("category_slug", None)
    lat, lng = data.pop("lat", None), data.pop("lng", None)
    if lat is not None and lng is not None:
        place.location = f"SRID=4326;POINT({lng} {lat})"
    if data.get("website") is not None:
        data["website"] = str(data["website"])
    for k, v in data.items():
        setattr(place, k, v)


@router.get("/stats")
def stats(_: User = Depends(require_staff), db: Session = Depends(get_db)) -> dict:
    count = lambda stmt: db.scalar(select(func.count()).select_from(stmt.subquery()))  # noqa: E731
    return {
        "places": count(select(Place.id)),
        "published": count(select(Place.id).where(Place.is_published)),
        "assessed": count(select(PQIScore.id).where(PQIScore.is_current)),
        "pending_verifications": count(select(Verification.id).where(Verification.status == VerificationStatus.pending)),
        "pending_reviews": count(select(Review.id).where(Review.status.in_([ReviewStatus.pending, ReviewStatus.flagged]))),
        "pending_claims": count(select(BusinessAccount.id).where(
            BusinessAccount.authorization_status == VerificationStatus.pending)),
        "open_appeals": count(select(Appeal.id).where(Appeal.status == AppealStatus.open)),
    }


@router.get("/places", response_model=list[PlaceSummary])
def list_places(q: str | None = None, limit: int = Query(100, le=500), offset: int = 0,
                _: User = Depends(require_staff), db: Session = Depends(get_db)):
    stmt = select(Place)
    if q:
        stmt = stmt.where(or_(Place.name.ilike(f"%{q}%"), Place.street_address.ilike(f"%{q}%")))
    places = list(db.scalars(stmt.order_by(Place.name).limit(limit).offset(offset)))
    return summaries(db, places, include_published=True)


@router.get("/places/{place_id}", response_model=PlaceDetail)
def admin_get_place(place_id: uuid.UUID, _: User = Depends(require_staff), db: Session = Depends(get_db)):
    place = db.get(Place, place_id)
    if place is None:
        raise HTTPException(404, "place not found")
    return detail(db, place, include_published=True)


@router.post("/places", response_model=PlaceDetail, status_code=201)
def create_place(body: PlaceIn, actor: User = Depends(require_staff), db: Session = Depends(get_db)):
    data = body.model_dump()
    src_name, src_url = data.pop("source_name"), data.pop("source_url")
    place = Place(slug=unique_slug(db, slugify(f"{body.name}-{body.city}")), collected_at=datetime.now(timezone.utc))
    _apply_fields(db, place, data)
    if src_name:
        place.data_source_id = get_or_create_source(db, src_name, str(src_url) if src_url else None,
                                                    SourceKind.public_web).id
    db.add(place)
    db.flush()
    _passport(db, place.id)
    audit(db, actor, "place.created", "place", place.id, {"name": place.name})
    db.commit()
    return detail(db, place, include_published=True)


@router.patch("/places/{place_id}", response_model=PlaceDetail)
def update_place(place_id: uuid.UUID, body: PlacePatch, actor: User = Depends(require_staff),
                 db: Session = Depends(get_db)):
    place = db.get(Place, place_id)
    if place is None:
        raise HTTPException(404, "place not found")
    changes = body.model_dump(exclude_unset=True)
    _apply_fields(db, place, dict(changes))
    audit(db, actor, "place.updated", "place", place.id, {"fields": sorted(changes)})
    db.commit()
    return detail(db, place, include_published=True)


def _verification_out(v: Verification) -> dict:
    return {"id": v.id, "place_id": v.place_id, "place_name": v.place.name, "verification_type": v.verification_type,
            "status": v.status, "subject": v.subject, "method": v.method, "evidence": v.evidence,
            "rejection_reason": v.rejection_reason, "created_at": v.created_at, "decided_at": v.decided_at}


@router.get("/verifications")
def list_verifications(status: VerificationStatus = VerificationStatus.pending, _: User = Depends(require_staff),
                       db: Session = Depends(get_db)) -> list[dict]:
    vs = db.scalars(select(Verification).where(Verification.status == status)
                    .order_by(Verification.created_at).limit(200)).all()
    return [_verification_out(v) for v in vs]


@router.post("/places/{place_id}/verifications", status_code=201)
def create_verification(place_id: uuid.UUID, body: VerificationIn, actor: User = Depends(require_staff),
                        db: Session = Depends(get_db)) -> dict:
    if db.get(Place, place_id) is None:
        raise HTTPException(404, "place not found")
    v = Verification(place_id=place_id, **body.model_dump())
    db.add(v)
    db.flush()
    audit(db, actor, "verification.opened", "verification", v.id, body.model_dump(mode="json"))
    db.commit()
    db.refresh(v)
    return _verification_out(v)


@router.post("/verifications/{verification_id}/decide")
def decide_verification(verification_id: uuid.UUID, body: DecisionIn, actor: User = Depends(require_staff),
                        db: Session = Depends(get_db)) -> dict:
    v = db.get(Verification, verification_id)
    if v is None:
        raise HTTPException(404, "verification not found")
    if body.status not in (VerificationStatus.verified, VerificationStatus.rejected):
        raise HTTPException(422, "status must be verified or rejected")
    if body.status is VerificationStatus.rejected and not body.rejection_reason:
        raise HTTPException(422, "a rejection needs a reason")
    now = datetime.now(timezone.utc)
    v.status, v.reviewer_id, v.decided_at = body.status, actor.id, now
    v.rejection_reason = body.rejection_reason
    if body.status is VerificationStatus.verified:
        passport = _passport(db, v.place_id)
        db.add(QualityPassportItem(
            passport_id=passport.id, item_type=PASSPORT_TYPE[v.verification_type],
            title_i18n={"en": v.subject, "sv": v.subject}, detail={"verification_type": v.verification_type.value},
            source_label=v.method, verification_method=v.method, status=InfoStatus.independently_verified,
            verification_id=v.id))
        place = db.get(Place, v.place_id)
        place.last_verified_at = now
        if v.verification_type is VerificationType.business_identity:
            place.info_status = InfoStatus.independently_verified
    audit(db, actor, f"verification.{body.status.value}", "verification", v.id,
          {"place_id": str(v.place_id), "reason": body.rejection_reason})
    db.commit()
    return _verification_out(v)


@router.get("/reviews", response_model=list[ReviewOut])
def list_reviews(status: ReviewStatus | None = None, _: User = Depends(require_staff), db: Session = Depends(get_db)):
    statuses = [status] if status else [ReviewStatus.pending, ReviewStatus.flagged]
    rs = db.scalars(select(Review).where(Review.status.in_(statuses)).order_by(Review.created_at).limit(200)).all()
    return [review_out(r, admin=True) for r in rs]


@router.post("/reviews/{review_id}/moderate", response_model=ReviewOut)
def moderate(review_id: uuid.UUID, body: ModerateIn, actor: User = Depends(require_staff),
             db: Session = Depends(get_db)):
    r = db.get(Review, review_id)
    if r is None:
        raise HTTPException(404, "review not found")
    r.status = body.status
    audit(db, actor, f"review.{body.status.value}", "review", r.id, {"place_id": str(r.place_id)})
    db.commit()
    return review_out(r, admin=True)


@router.get("/claims")
def list_claims(status: VerificationStatus = VerificationStatus.pending, _: User = Depends(require_staff),
                db: Session = Depends(get_db)) -> list[dict]:
    bas = db.scalars(select(BusinessAccount).where(BusinessAccount.authorization_status == status)).all()
    return [{"id": b.id, "place_id": b.place_id, "place_name": b.place.name, "user_email": b.user.email,
             "role_title": b.role_title, "authorization_status": b.authorization_status,
             "created_at": b.created_at} for b in bas]


@router.post("/claims/{claim_id}/decide")
def decide_claim(claim_id: uuid.UUID, body: DecisionIn, actor: User = Depends(require_staff),
                 db: Session = Depends(get_db)) -> dict:
    b = db.get(BusinessAccount, claim_id)
    if b is None:
        raise HTTPException(404, "claim not found")
    if body.status not in (VerificationStatus.verified, VerificationStatus.rejected):
        raise HTTPException(422, "status must be verified or rejected")
    b.authorization_status = body.status
    if body.status is VerificationStatus.verified and b.user.role is UserRole.user:
        b.user.role = UserRole.business_owner
    audit(db, actor, f"claim.{body.status.value}", "business_account", b.id, {"place_id": str(b.place_id)})
    db.commit()
    return {"id": b.id, "authorization_status": b.authorization_status}


@router.get("/appeals")
def list_appeals(_: User = Depends(require_staff), db: Session = Depends(get_db)) -> list[dict]:
    aps = db.scalars(select(Appeal).order_by(Appeal.status, Appeal.created_at.desc()).limit(200)).all()
    return [{"id": a.id, "place_id": a.place_id, "place_name": a.place.name, "message": a.message,
             "evidence_url": a.evidence_url, "status": a.status, "resolution": a.resolution,
             "created_at": a.created_at} for a in aps]


@router.post("/appeals/{appeal_id}/resolve")
def resolve_appeal(appeal_id: uuid.UUID, body: ResolveIn, actor: User = Depends(require_staff),
                   db: Session = Depends(get_db)) -> dict:
    a = db.get(Appeal, appeal_id)
    if a is None:
        raise HTTPException(404, "appeal not found")
    a.status, a.resolution = AppealStatus.resolved, body.resolution
    a.resolved_at, a.resolved_by_id = datetime.now(timezone.utc), actor.id
    audit(db, actor, "appeal.resolved", "appeal", a.id, {"place_id": str(a.place_id)})
    db.commit()
    return {"id": a.id, "status": a.status}


@router.post("/places/{place_id}/assessments", response_model=AssessmentOut)
def trigger_assessment(place_id: uuid.UUID, trigger: AssessmentTrigger = AssessmentTrigger.manual,
                       actor: User = Depends(require_staff), db: Session = Depends(get_db)):
    try:
        run, r = run_assessment(db, place_id, trigger, actor_id=actor.id)
    except LookupError:
        raise HTTPException(404, "place not found")
    return AssessmentOut(run_id=run.id, score=r.score, tier=r.tier, confidence=r.confidence.level,
                         recommendable=r.recommendable, reasons=r.reasons)


@router.get("/audit-log")
def audit_log(limit: int = Query(100, le=500), _: User = Depends(require_staff),
              db: Session = Depends(get_db)) -> list[dict]:
    rows = db.execute(select(AuditLog, User.email).outerjoin(User, User.id == AuditLog.actor_id)
                      .order_by(AuditLog.created_at.desc()).limit(limit)).all()
    return [{"id": a.id, "actor_email": email, "action": a.action, "entity_type": a.entity_type,
             "entity_id": a.entity_id, "payload": a.payload, "created_at": a.created_at} for a, email in rows]


@router.post("/import/osm")
def import_from_osm(actor: User = Depends(require_staff), db: Session = Depends(get_db)) -> dict:
    from app.services.osm_import import import_osm
    try:
        result = import_osm(db)
    except Exception as exc:
        raise HTTPException(502, f"OpenStreetMap import failed: {exc}")
    db.add(AuditLog(actor_id=actor.id, action="import.osm", entity_type="data_source", entity_id=actor.id, payload=result))
    db.commit()
    return result
