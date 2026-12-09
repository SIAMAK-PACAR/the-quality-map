import uuid

from geoalchemy2 import Geography
from sqlalchemy import Boolean, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, Timestamps, UUIDPk
from app.models.provenance import Provenance


class Place(UUIDPk, Timestamps, Provenance, Base):
    __tablename__ = "place"
    __table_args__ = (UniqueConstraint("feedback_token", name="uq_place_feedback_token"),)

    name: Mapped[str] = mapped_column(String(300), index=True)
    slug: Mapped[str] = mapped_column(String(320), unique=True)
    category_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("category.id", ondelete="RESTRICT"), index=True
    )
    # finer business type shown as the map icon, e.g. cafe, car_wash, hairdresser
    subtype: Mapped[str | None] = mapped_column(String(40), index=True)
    feedback_token: Mapped[str | None] = mapped_column(String(32))  # in-store QR link
    org_number: Mapped[str | None] = mapped_column(String(32), index=True)  # e.g. Swedish org.nr
    external_ref: Mapped[str | None] = mapped_column(String(100), unique=True)  # e.g. "osm:node/123"
    country_code: Mapped[str] = mapped_column(String(2), default="SE", index=True)
    city: Mapped[str] = mapped_column(String(120), index=True)
    street_address: Mapped[str | None] = mapped_column(String(300))
    postal_code: Mapped[str | None] = mapped_column(String(20))
    location = mapped_column(Geography(geometry_type="POINT", srid=4326), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40))
    website: Mapped[str | None] = mapped_column(String(500))
    description_i18n: Mapped[dict] = mapped_column(JSONB, default=dict)
    opening_hours: Mapped[dict | None] = mapped_column(JSONB)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False)
    notes_internal: Mapped[str | None] = mapped_column(Text)

    category = relationship("Category")
    services = relationship("Service", back_populates="place", cascade="all, delete-orphan")
    pqi_scores = relationship("PQIScore", back_populates="place", cascade="all, delete-orphan")
    evidence_confidences = relationship("EvidenceConfidence", back_populates="place", cascade="all, delete-orphan")
    passport = relationship("QualityPassport", back_populates="place", uselist=False, cascade="all, delete-orphan")
    verifications = relationship("Verification", back_populates="place", cascade="all, delete-orphan")
