"""Basic review authenticity checks (dev priority 10). Produces a 0..1 score + flags; humans moderate."""
from datetime import datetime, timedelta, timezone
from difflib import SequenceMatcher

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import BusinessAccount, Review, User


def assess_review(db: Session, user: User, place_id, body: str, rating: int) -> tuple[float, list[str]]:
    flags: list[str] = []
    score = 1.0
    now = datetime.now(timezone.utc)

    owns = db.scalar(select(BusinessAccount).where(BusinessAccount.user_id == user.id,
                                                   BusinessAccount.place_id == place_id))
    if owns:
        flags.append("author_is_business_representative")
        score -= 0.9
    if user.created_at and now - user.created_at < timedelta(days=1):
        flags.append("new_account")
        score -= 0.15
    recent_for_place = db.scalar(select(func.count()).select_from(Review).where(
        Review.place_id == place_id, Review.created_at > now - timedelta(hours=24)))
    if recent_for_place and recent_for_place >= 5:
        flags.append("review_burst_for_place")
        score -= 0.2
    user_today = db.scalar(select(func.count()).select_from(Review).where(
        Review.user_id == user.id, Review.created_at > now - timedelta(hours=24)))
    if user_today and user_today >= 5:
        flags.append("many_reviews_by_user_today")
        score -= 0.2
    others = db.scalars(select(Review.body).where(Review.place_id == place_id, Review.body.is_not(None))
                        .order_by(Review.created_at.desc()).limit(50)).all()
    if any(SequenceMatcher(None, body.lower(), o.lower()).ratio() > 0.85 for o in others):
        flags.append("near_duplicate_text")
        score -= 0.4
    if len(body.split()) < 8:
        flags.append("very_short")
        score -= 0.1
    if rating in (1, 5) and len(set(body.lower().split())) < 6:
        flags.append("extreme_rating_low_detail")
        score -= 0.1
    return max(0.0, round(score, 2)), flags
