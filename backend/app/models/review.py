import uuid
from datetime import date

from sqlalchemy import Boolean, CheckConstraint, Date, Enum, Float, ForeignKey, SmallInteger, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, Timestamps, UUIDPk
from app.models.enums import ReviewStatus


class Review(UUIDPk, Timestamps, Base):
    __tablename__ = "review"
    __table_args__ = (CheckConstraint("rating BETWEEN 1 AND 5", name="ck_review_rating"),)

    place_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("place.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("app_user.id", ondelete="SET NULL"), index=True)
    data_source_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("data_source.id", ondelete="SET NULL"))
    rating: Mapped[int] = mapped_column(SmallInteger)
    # optional per-dimension sub-ratings 1..5, keyed by PQIDimension value
    dimension_ratings: Mapped[dict | None] = mapped_column(JSONB)
    body: Mapped[str | None] = mapped_column(Text)
    language: Mapped[str | None] = mapped_column(String(5))
    experience_date: Mapped[date | None] = mapped_column(Date)
    is_verified_experience: Mapped[bool] = mapped_column(Boolean, default=False)  # proof of purchase/visit
    authenticity_score: Mapped[float | None] = mapped_column(Float)  # 0..1 from authenticity checks
    status: Mapped[ReviewStatus] = mapped_column(Enum(ReviewStatus, name="review_status"), default=ReviewStatus.pending)
    business_response: Mapped[str | None] = mapped_column(Text)

    place = relationship("Place")
    author = relationship("User")
