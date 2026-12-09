import uuid
from datetime import datetime

from sqlalchemy import (Boolean, CheckConstraint, DateTime, Enum, Float, ForeignKey, Index, String, Text,
                        UniqueConstraint, func, text)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, Timestamps, UUIDPk
from app.models.enums import (AssessmentStatus, AssessmentTrigger, ConfidenceLevel, InfoStatus, PassportItemType,
                              PQITier, VerificationStatus, VerificationType)

_place_fk = lambda: mapped_column(UUID(as_uuid=True), ForeignKey("place.id", ondelete="CASCADE"), index=True)  # noqa: E731


class AssessmentRun(UUIDPk, Timestamps, Base):
    __tablename__ = "assessment_run"

    place_id: Mapped[uuid.UUID] = _place_fk()
    trigger: Mapped[AssessmentTrigger] = mapped_column(Enum(AssessmentTrigger, name="assessment_trigger"))
    status: Mapped[AssessmentStatus] = mapped_column(
        Enum(AssessmentStatus, name="assessment_status"), default=AssessmentStatus.pending
    )
    methodology_version: Mapped[str] = mapped_column(String(20))
    inputs_snapshot: Mapped[dict | None] = mapped_column(JSONB)   # exact inputs used, for audit/reproducibility
    result_snapshot: Mapped[dict | None] = mapped_column(JSONB)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    error: Mapped[str | None] = mapped_column(Text)
    initiated_by_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("app_user.id", ondelete="SET NULL"))


class PQIScore(UUIDPk, Timestamps, Base):
    __tablename__ = "pqi_score"
    __table_args__ = (
        CheckConstraint("score IS NULL OR (score >= 0 AND score <= 100)", name="ck_pqi_range"),
        CheckConstraint(
            "(score IS NULL AND tier = 'insufficient_evidence') OR (score IS NOT NULL AND tier <> 'insufficient_evidence')",
            name="ck_pqi_null_iff_insufficient",
        ),
        Index("uq_pqi_current_per_place", "place_id", unique=True, postgresql_where=text("is_current")),
    )

    place_id: Mapped[uuid.UUID] = _place_fk()
    assessment_run_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("assessment_run.id", ondelete="SET NULL"))
    score: Mapped[float | None] = mapped_column(Float)  # NULL when evidence is insufficient
    tier: Mapped[PQITier] = mapped_column(Enum(PQITier, name="pqi_tier"))
    dimension_scores: Mapped[dict] = mapped_column(JSONB, default=dict)
    weights_used: Mapped[dict] = mapped_column(JSONB, default=dict)
    methodology_version: Mapped[str] = mapped_column(String(20))
    is_current: Mapped[bool] = mapped_column(Boolean, default=True)
    calculated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    place = relationship("Place", back_populates="pqi_scores")


class PQIScoreHistory(UUIDPk, Base):
    """Append-only log of every PQI change (mandatory full history)."""
    __tablename__ = "pqi_score_history"

    place_id: Mapped[uuid.UUID] = _place_fk()
    pqi_score_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("pqi_score.id", ondelete="CASCADE"))
    previous_score: Mapped[float | None] = mapped_column(Float)
    new_score: Mapped[float | None] = mapped_column(Float)
    previous_tier: Mapped[PQITier | None] = mapped_column(Enum(PQITier, name="pqi_tier"))
    new_tier: Mapped[PQITier] = mapped_column(Enum(PQITier, name="pqi_tier"))
    reason: Mapped[str] = mapped_column(Text)
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)


class EvidenceConfidence(UUIDPk, Timestamps, Base):
    __tablename__ = "evidence_confidence"
    __table_args__ = (
        CheckConstraint("value >= 0 AND value <= 1", name="ck_ec_range"),
        Index("uq_ec_current_per_place", "place_id", unique=True, postgresql_where=text("is_current")),
    )

    place_id: Mapped[uuid.UUID] = _place_fk()
    assessment_run_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("assessment_run.id", ondelete="SET NULL"))
    level: Mapped[ConfidenceLevel] = mapped_column(Enum(ConfidenceLevel, name="confidence_level"))
    value: Mapped[float] = mapped_column(Float)
    factors: Mapped[dict] = mapped_column(JSONB, default=dict)  # per-factor sub-scores, shown to users
    is_current: Mapped[bool] = mapped_column(Boolean, default=True)
    calculated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    place = relationship("Place", back_populates="evidence_confidences")


class QualityPassport(UUIDPk, Timestamps, Base):
    __tablename__ = "quality_passport"
    __table_args__ = (UniqueConstraint("place_id"),)

    place_id: Mapped[uuid.UUID] = _place_fk()
    place = relationship("Place", back_populates="passport")
    items = relationship("QualityPassportItem", back_populates="passport", cascade="all, delete-orphan",
                         order_by="QualityPassportItem.recorded_at.desc()")


class QualityPassportItem(UUIDPk, Timestamps, Base):
    __tablename__ = "quality_passport_item"

    passport_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("quality_passport.id", ondelete="CASCADE"), index=True)
    item_type: Mapped[PassportItemType] = mapped_column(Enum(PassportItemType, name="passport_item_type"))
    title_i18n: Mapped[dict] = mapped_column(JSONB, default=dict)
    detail: Mapped[dict | None] = mapped_column(JSONB)
    # every item carries source, verification method, date and status
    data_source_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("data_source.id", ondelete="SET NULL"))
    source_label: Mapped[str] = mapped_column(String(200))
    verification_method: Mapped[str] = mapped_column(String(200))
    status: Mapped[InfoStatus] = mapped_column(Enum(InfoStatus, name="info_status"))
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    verification_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("verification.id", ondelete="SET NULL"))

    passport = relationship("QualityPassport", back_populates="items")


class Verification(UUIDPk, Timestamps, Base):
    __tablename__ = "verification"

    place_id: Mapped[uuid.UUID] = _place_fk()
    verification_type: Mapped[VerificationType] = mapped_column(Enum(VerificationType, name="verification_type"))
    status: Mapped[VerificationStatus] = mapped_column(
        Enum(VerificationStatus, name="verification_status"), default=VerificationStatus.pending
    )
    subject: Mapped[str] = mapped_column(String(300))       # what is verified, e.g. "Org.nr 556xxx-xxxx"
    method: Mapped[str] = mapped_column(String(200))         # e.g. "Bolagsverket registry lookup"
    evidence: Mapped[dict | None] = mapped_column(JSONB)
    data_source_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("data_source.id", ondelete="SET NULL"))
    reviewer_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("app_user.id", ondelete="SET NULL"))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    rejection_reason: Mapped[str | None] = mapped_column(Text)

    place = relationship("Place", back_populates="verifications")


class AuditLog(UUIDPk, Base):
    """Section 13: complete audit log for all quality decisions. Append-only."""
    __tablename__ = "audit_log"

    actor_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("app_user.id", ondelete="SET NULL"))
    action: Mapped[str] = mapped_column(String(100), index=True)
    entity_type: Mapped[str] = mapped_column(String(60))
    entity_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), index=True)
    payload: Mapped[dict | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
