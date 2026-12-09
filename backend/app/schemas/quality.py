import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.enums import ConfidenceLevel, InfoStatus, PassportItemType, PQITier, VerificationStatus, VerificationType


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class ConfidenceOut(ORM):
    level: ConfidenceLevel
    value: float
    factors: dict[str, float]
    calculated_at: datetime


class PQIOut(ORM):
    score: float | None
    tier: PQITier
    dimension_scores: dict[str, float | None]
    weights_used: dict[str, float]
    methodology_version: str
    calculated_at: datetime


class QualityOut(BaseModel):
    place_id: uuid.UUID
    pqi: PQIOut | None
    confidence: ConfidenceOut | None
    note: str


class HistoryOut(ORM):
    previous_score: float | None
    new_score: float | None
    previous_tier: PQITier | None
    new_tier: PQITier
    reason: str
    changed_at: datetime


class PassportItemOut(ORM):
    item_type: PassportItemType
    title_i18n: dict
    detail: dict | None
    source_label: str
    verification_method: str
    status: InfoStatus
    recorded_at: datetime


class VerificationOut(ORM):
    verification_type: VerificationType
    status: VerificationStatus
    subject: str
    method: str
    decided_at: datetime | None


class PlaceSummary(ORM):
    id: uuid.UUID
    name: str
    city: str
    street_address: str | None
    info_status: InfoStatus
    pqi_score: float | None = None
    pqi_tier: PQITier = PQITier.insufficient_evidence
    confidence: ConfidenceLevel = ConfidenceLevel.insufficient
    distance_m: float | None = None


class AssessmentOut(BaseModel):
    run_id: uuid.UUID
    score: float | None
    tier: PQITier
    confidence: ConfidenceLevel
    recommendable: bool
    reasons: list[str]
