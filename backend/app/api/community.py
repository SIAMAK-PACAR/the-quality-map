import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.api.public import published_place, review_out
from app.core.config import settings
from app.core.security import create_token, hash_password, verify_password
from app.db.session import get_db
from app.models import Appeal, AuditLog, BusinessAccount, Review, User
from app.models.enums import PQIDimension, ReviewStatus, UserRole, VerificationStatus
from app.schemas.places import (AppealIn, ClaimIn, LoginIn, RegisterIn, ResponseIn, ReviewIn, ReviewOut, TokenOut,
                                UserOut)
from app.services.authenticity import assess_review

router = APIRouter()
SUB_DIMS = {PQIDimension.service_quality.value, PQIDimension.facilities_experience.value}


def _approved_owner(db: Session, user: User, place_id: uuid.UUID) -> None:
    ok = db.scalar(select(BusinessAccount).where(
        BusinessAccount.user_id == user.id, BusinessAccount.place_id == place_id,
        BusinessAccount.authorization_status == VerificationStatus.verified))
    if not ok:
        raise HTTPException(403, "only a verified representative of this business can do this")


@router.post("/auth/register", response_model=TokenOut, status_code=201, tags=["auth"])
def register(body: RegisterIn, db: Session = Depends(get_db)):
    email = body.email.lower()
    is_first_admin = bool(settings.bootstrap_admin_email and email == settings.bootstrap_admin_email.lower()
                          and not db.scalar(select(func.count()).select_from(User).where(User.role == UserRole.admin)))
    user = User(email=email, password_hash=hash_password(body.password), display_name=body.display_name,
                role=UserRole.admin if is_first_admin else UserRole.user)
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "email already registered")
    return TokenOut(access_token=create_token(str(user.id), user.role.value), user=UserOut.model_validate(user))


@router.post("/auth/login", response_model=TokenOut, tags=["auth"])
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or not verify_password(body.password, user.password_hash) or not user.is_active:
        raise HTTPException(401, "wrong email or password")
    return TokenOut(access_token=create_token(str(user.id), user.role.value), user=UserOut.model_validate(user))


@router.get("/auth/me", response_model=UserOut, tags=["auth"])
def me(user: User = Depends(current_user)):
    return user


@router.post("/places/{place_id}/reviews", response_model=ReviewOut, status_code=201, tags=["reviews"])
def create_review(place_id: uuid.UUID, body: ReviewIn, user: User = Depends(current_user),
                  db: Session = Depends(get_db)):
    published_place(db, place_id)
    if db.scalar(select(Review).where(Review.place_id == place_id, Review.user_id == user.id,
                                      Review.status != ReviewStatus.removed)):
        raise HTTPException(409, "you have already reviewed this place")
    dims = {k: v for k, v in (body.dimension_ratings or {}).items() if k in SUB_DIMS and 1 <= v <= 5} or None
    score, flags = assess_review(db, user, place_id, body.body, body.rating)
    r = Review(place_id=place_id, user_id=user.id, rating=body.rating, dimension_ratings=dims, body=body.body,
               experience_date=body.experience_date, language=user.locale, authenticity_score=score,
               status=ReviewStatus.flagged if score < 0.5 else ReviewStatus.pending,
               is_verified_experience=False)  # set true only when proof of visit is verified
    db.add(r)
    db.flush()
    db.add(AuditLog(actor_id=user.id, action="review.submitted", entity_type="review", entity_id=r.id,
                    payload={"authenticity_score": score, "flags": flags}))
    db.commit()
    db.refresh(r)
    return review_out(r)


@router.post("/places/{place_id}/claim", status_code=201, tags=["business"])
def claim(place_id: uuid.UUID, body: ClaimIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    published_place(db, place_id)
    existing = db.scalar(select(BusinessAccount).where(BusinessAccount.user_id == user.id,
                                                       BusinessAccount.place_id == place_id))
    if existing:
        return {"id": existing.id, "authorization_status": existing.authorization_status}
    ba = BusinessAccount(user_id=user.id, place_id=place_id, role_title=body.role_title)
    db.add(ba)
    db.flush()
    db.add(AuditLog(actor_id=user.id, action="claim.submitted", entity_type="place", entity_id=place_id,
                    payload={"business_account_id": str(ba.id)}))
    db.commit()
    return {"id": ba.id, "authorization_status": ba.authorization_status}


@router.post("/places/{place_id}/appeals", status_code=201, tags=["business"])
def appeal(place_id: uuid.UUID, body: AppealIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    published_place(db, place_id)
    _approved_owner(db, user, place_id)
    a = Appeal(place_id=place_id, submitted_by_id=user.id, message=body.message,
               evidence_url=str(body.evidence_url) if body.evidence_url else None)
    db.add(a)
    db.flush()
    db.add(AuditLog(actor_id=user.id, action="appeal.submitted", entity_type="place", entity_id=place_id,
                    payload={"appeal_id": str(a.id)}))
    db.commit()
    return {"id": a.id, "status": a.status}


@router.post("/reviews/{review_id}/response", response_model=ReviewOut, tags=["business"])
def respond(review_id: uuid.UUID, body: ResponseIn, user: User = Depends(current_user),
            db: Session = Depends(get_db)):
    r = db.get(Review, review_id)
    if r is None or r.status != ReviewStatus.published:
        raise HTTPException(404, "review not found")
    _approved_owner(db, user, r.place_id)
    r.business_response = body.body
    db.add(AuditLog(actor_id=user.id, action="review.business_response", entity_type="review", entity_id=r.id,
                    payload={"at": datetime.now(timezone.utc).isoformat()}))
    db.commit()
    return review_out(r)
