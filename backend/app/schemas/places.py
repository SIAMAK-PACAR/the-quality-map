import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, HttpUrl

from app.models.enums import (ConfidenceLevel, InfoStatus, PQITier, ReviewStatus, UserRole, VerificationStatus,
                              VerificationType)
from app.schemas.quality import QualityOut, VerificationOut


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class CategoryOut(ORM):
    id: uuid.UUID
    slug: str
    name_i18n: dict
    is_active: bool


class PlaceSummary(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    category_slug: str
    subtype: str | None = None
    city: str
    street_address: str | None
    lat: float | None
    lng: float | None
    info_status: InfoStatus
    identity_verified: bool = False
    pqi_score: float | None = None
    pqi_tier: PQITier = PQITier.insufficient_evidence
    confidence: ConfidenceLevel = ConfidenceLevel.insufficient
    distance_m: float | None = None
    is_published: bool | None = None


class PriceOut(ORM):
    amount_min: Decimal | None
    amount_max: Decimal | None
    currency: str
    unit: str | None
    info_status: InfoStatus


class ServiceOut(ORM):
    id: uuid.UUID
    name_i18n: dict
    is_confirmed: bool
    info_status: InfoStatus
    prices: list[PriceOut]


class SourceOut(BaseModel):
    name: str
    url: str | None


class PlaceDetail(PlaceSummary):
    description_i18n: dict
    phone: str | None
    website: str | None
    postal_code: str | None
    org_number: str | None
    opening_hours: dict | None
    source: SourceOut | None
    collected_at: datetime | None
    last_verified_at: datetime | None
    services: list[ServiceOut]
    quality: QualityOut
    verifications: list[VerificationOut]


class PlaceIn(BaseModel):
    name: str = Field(min_length=2, max_length=300)
    category_slug: str
    subtype: str | None = Field(None, max_length=40)
    city: str = "Helsingborg"
    street_address: str | None = None
    postal_code: str | None = None
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)
    phone: str | None = None
    website: HttpUrl | None = None
    org_number: str | None = None
    source_name: str | None = None
    source_url: HttpUrl | None = None
    info_status: InfoStatus = InfoStatus.unverified
    is_published: bool = False


class PlacePatch(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=300)
    category_slug: str | None = None
    subtype: str | None = Field(None, max_length=40)
    city: str | None = None
    street_address: str | None = None
    postal_code: str | None = None
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)
    phone: str | None = None
    website: HttpUrl | None = None
    org_number: str | None = None
    info_status: InfoStatus | None = None
    is_published: bool | None = None


# --- auth
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=200)
    display_name: str = Field(min_length=1, max_length=120)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(ORM):
    id: uuid.UUID
    email: str
    display_name: str | None
    role: UserRole
    locale: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- community
class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    dimension_ratings: dict[str, int] | None = None
    body: str = Field(min_length=20, max_length=5000)
    experience_date: date | None = None


class ReviewOut(BaseModel):
    id: uuid.UUID
    rating: int
    dimension_ratings: dict | None
    body: str | None
    experience_date: date | None
    is_verified_experience: bool
    business_response: str | None
    created_at: datetime
    author_name: str | None
    status: ReviewStatus | None = None
    place_id: uuid.UUID | None = None
    place_name: str | None = None
    authenticity_score: float | None = None


class ClaimIn(BaseModel):
    role_title: str = Field(min_length=2, max_length=100)


class AppealIn(BaseModel):
    message: str = Field(min_length=20, max_length=5000)
    evidence_url: HttpUrl | None = None


class ResponseIn(BaseModel):
    body: str = Field(min_length=5, max_length=3000)


# --- admin
class VerificationIn(BaseModel):
    verification_type: VerificationType
    subject: str = Field(min_length=2, max_length=300)
    method: str = Field(min_length=2, max_length=200)
    evidence: dict | None = None


class DecisionIn(BaseModel):
    status: VerificationStatus
    rejection_reason: str | None = None


class ModerateIn(BaseModel):
    status: ReviewStatus


class ResolveIn(BaseModel):
    resolution: str = Field(min_length=5, max_length=5000)


class AdvisorIn(BaseModel):
    question: str = Field(min_length=3, max_length=1000)
    locale: str = "sv"
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)


class AdvisorOut(BaseModel):
    answer: str
    places: list[PlaceSummary]
    grounded: bool = True
