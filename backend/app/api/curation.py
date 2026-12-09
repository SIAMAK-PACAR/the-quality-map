import secrets
import uuid
from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.admin import audit
from app.api.deps import current_user, require_staff
from app.api.public import review_out
from app.db.session import get_db
from app.models import AuditLog, Inspection, ListEntry, Place, Review, User
from app.models.curation import CandidateStatus, VisitType
from app.models.enums import AssessmentTrigger, ReviewStatus
from app.quality.checklists import CHECKLISTS, LISTS, checklist_json
from app.schemas.places import PlaceSummary, ReviewIn, ReviewOut
from app.schemas.quality import AssessmentOut
from app.services.assessment import run_assessment
from app.services.authenticity import assess_review
from app.services.curation import list_detail, list_summary, selected_rows
from app.services.places import summaries

router = APIRouter()


def _list_or_404(key: str) -> str:
    if key not in LISTS:
        raise HTTPException(404, "list not found")
    return key


# ---------- public
@router.get("/lists", tags=["best-of"])
def lists(db: Session = Depends(get_db)) -> list[dict]:
    return [list_summary(db, k) for k in LISTS]


@router.get("/lists/{key}", tags=["best-of"])
def get_list(key: str, locale: str = Query("sv", pattern="^(sv|en)$"), db: Session = Depends(get_db)) -> dict:
    return list_detail(db, _list_or_404(key), locale)


def _place_by_token(db: Session, token: str) -> Place:
    place = db.scalar(select(Place).where(Place.feedback_token == token))
    if place is None or not place.is_published:
        raise HTTPException(404, "unknown feedback link")
    return place


@router.get("/feedback/{token}", tags=["reviews"])
def feedback_place(token: str, db: Session = Depends(get_db)) -> dict:
    place = _place_by_token(db, token)
    return {"place": summaries(db, [place])[0]}


@router.post("/feedback/{token}", response_model=ReviewOut, status_code=201, tags=["reviews"])
def feedback_submit(token: str, body: ReviewIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    place = _place_by_token(db, token)
    if db.scalar(select(Review).where(Review.place_id == place.id, Review.user_id == user.id,
                                      Review.status != ReviewStatus.removed)):
        raise HTTPException(409, "you have already reviewed this place")
    dims = {k: v for k, v in (body.dimension_ratings or {}).items()
            if k in ("service_quality", "facilities_experience") and 1 <= v <= 5} or None
    score, flags = assess_review(db, user, place.id, body.body, body.rating)
    r = Review(place_id=place.id, user_id=user.id, rating=body.rating, dimension_ratings=dims, body=body.body,
               experience_date=body.experience_date or date.today(), language=user.locale, authenticity_score=score,
               is_verified_experience=True,  # reached through the in-store QR link
               status=ReviewStatus.flagged if score < 0.5 else ReviewStatus.pending)
    db.add(r)
    db.flush()
    db.add(AuditLog(actor_id=user.id, action="review.submitted_via_qr", entity_type="review", entity_id=r.id,
                    payload={"authenticity_score": score, "flags": flags}))
    db.commit()
    db.refresh(r)
    return review_out(r)


# ---------- staff
@router.get("/checklists/{key}", tags=["admin"])
def get_checklist(key: str, _: User = Depends(require_staff)) -> dict:
    if key not in CHECKLISTS:
        raise HTTPException(404, "checklist not found")
    return checklist_json(key)


class CandidateIn(BaseModel):
    place_id: uuid.UUID
    nomination_reason: str = Field(min_length=5, max_length=2000)
    signals: list[dict] | None = None


class CandidatePatch(BaseModel):
    status: CandidateStatus


def _candidate_out(db: Session, e: ListEntry, selected_ids: set) -> dict:
    stats = db.execute(select(func.count(Inspection.id), func.max(Inspection.visited_at))
                       .where(Inspection.place_id == e.place_id, Inspection.list_key == e.list_key)).one()
    return {"entry_id": e.id, "list_key": e.list_key, "status": e.status, "nomination_reason": e.nomination_reason,
            "signals": e.signals or [], "added_at": e.created_at, "inspections_count": stats[0],
            "last_inspection_at": stats[1], "selected": e.place_id in selected_ids,
            "place": summaries(db, [e.place], include_published=True)[0]}


@router.get("/admin/lists/{key}/candidates", tags=["admin"])
def candidates(key: str, _: User = Depends(require_staff), db: Session = Depends(get_db)) -> list[dict]:
    _list_or_404(key)
    selected = {r[0].id for r in selected_rows(db, key)}
    entries = db.scalars(select(ListEntry).where(ListEntry.list_key == key)
                         .order_by(ListEntry.status, ListEntry.created_at)).all()
    return [_candidate_out(db, e, selected) for e in entries]


@router.post("/admin/lists/{key}/candidates", status_code=201, tags=["admin"])
def add_candidate(key: str, body: CandidateIn, actor: User = Depends(require_staff), db: Session = Depends(get_db)) -> dict:
    _list_or_404(key)
    place = db.get(Place, body.place_id)
    if place is None:
        raise HTTPException(404, "place not found")
    e = db.scalar(select(ListEntry).where(ListEntry.list_key == key, ListEntry.place_id == place.id))
    if e is None:
        e = ListEntry(list_key=key, place_id=place.id, nomination_reason=body.nomination_reason,
                      signals=body.signals or [], added_by_id=actor.id)
        db.add(e)
        db.flush()
        audit(db, actor, "candidate.nominated", "place", place.id, {"list": key})
        db.commit()
    return _candidate_out(db, e, {r[0].id for r in selected_rows(db, key)})


@router.patch("/admin/candidates/{entry_id}", tags=["admin"])
def patch_candidate(entry_id: uuid.UUID, body: CandidatePatch, actor: User = Depends(require_staff),
                    db: Session = Depends(get_db)) -> dict:
    e = db.get(ListEntry, entry_id)
    if e is None:
        raise HTTPException(404, "candidate not found")
    e.status = body.status
    audit(db, actor, f"candidate.{body.status.value}", "place", e.place_id, {"list": e.list_key})
    db.commit()
    return _candidate_out(db, e, {r[0].id for r in selected_rows(db, e.list_key)})


class InspectionIn(BaseModel):
    list_key: str
    visited_at: date
    visit_type: VisitType
    answers: dict[str, int | float | bool | None]
    notes: str | None = Field(None, max_length=5000)


@router.post("/admin/places/{place_id}/inspections", status_code=201, tags=["admin"])
def create_inspection(place_id: uuid.UUID, body: InspectionIn, actor: User = Depends(require_staff),
                      db: Session = Depends(get_db)) -> dict:
    if db.get(Place, place_id) is None:
        raise HTTPException(404, "place not found")
    checklist = CHECKLISTS.get(body.list_key)
    if checklist is None:
        raise HTTPException(422, "unknown list_key")
    if body.visited_at > date.today():
        raise HTTPException(422, "visit date cannot be in the future")
    known = checklist.items()
    unknown = set(body.answers) - set(known)
    if unknown:
        raise HTTPException(422, f"unknown checklist items: {sorted(unknown)}")
    for k, v in body.answers.items():
        item = known[k]
        if v is None:
            continue
        if item.kind == "yesno" and not isinstance(v, bool):
            raise HTTPException(422, f"{k} expects true/false")
        if item.kind == "scale" and (isinstance(v, bool) or not 1 <= float(v) <= 5):
            raise HTTPException(422, f"{k} expects 1-5")
    if not any(v is not None for v in body.answers.values()):
        raise HTTPException(422, "no items answered")
    insp = Inspection(place_id=place_id, list_key=body.list_key, checklist_version=checklist.version,
                      assessor_id=actor.id, visited_at=body.visited_at, visit_type=body.visit_type,
                      answers=body.answers, notes=body.notes)
    db.add(insp)
    db.flush()
    audit(db, actor, "inspection.recorded", "place", place_id,
          {"inspection_id": str(insp.id), "list": body.list_key, "visit_type": body.visit_type.value})
    db.commit()
    run, r = run_assessment(db, place_id, AssessmentTrigger.new_evidence, actor_id=actor.id)
    return {"inspection_id": insp.id, "assessment": AssessmentOut(
        run_id=run.id, score=r.score, tier=r.tier, confidence=r.confidence.level, recommendable=r.recommendable,
        reasons=r.reasons)}


@router.get("/admin/places/{place_id}/inspections", tags=["admin"])
def list_inspections(place_id: uuid.UUID, _: User = Depends(require_staff), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.scalars(select(Inspection).where(Inspection.place_id == place_id)
                      .order_by(Inspection.visited_at.desc())).all()
    return [{"id": i.id, "list_key": i.list_key, "visited_at": i.visited_at, "visit_type": i.visit_type,
             "assessor_email": i.assessor.email if i.assessor else None, "answers": i.answers, "notes": i.notes,
             "created_at": i.created_at} for i in rows]


@router.get("/admin/places/{place_id}/feedback-link", tags=["admin"])
def feedback_link(place_id: uuid.UUID, actor: User = Depends(require_staff), db: Session = Depends(get_db)) -> dict:
    place = db.get(Place, place_id)
    if place is None:
        raise HTTPException(404, "place not found")
    if not place.feedback_token:
        place.feedback_token = secrets.token_urlsafe(12)
        audit(db, actor, "feedback_link.created", "place", place.id)
        db.commit()
    return {"token": place.feedback_token, "path": f"/feedback/{place.feedback_token}"}
