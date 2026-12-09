import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import Boolean, Date, ForeignKey, Numeric, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, Timestamps, UUIDPk
from app.models.provenance import Provenance


class Service(UUIDPk, Timestamps, Provenance, Base):
    __tablename__ = "service"

    place_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("place.id", ondelete="CASCADE"), index=True)
    name_i18n: Mapped[dict] = mapped_column(JSONB, default=dict)
    code: Mapped[str | None] = mapped_column(String(100))  # normalized service code within category
    is_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)  # only true after a Verification

    place = relationship("Place", back_populates="services")
    prices = relationship("Price", back_populates="service", cascade="all, delete-orphan")


class Price(UUIDPk, Timestamps, Provenance, Base):
    __tablename__ = "price"

    service_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("service.id", ondelete="CASCADE"), index=True)
    amount_min: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    amount_max: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    currency: Mapped[str] = mapped_column(String(3), default="SEK")
    unit: Mapped[str | None] = mapped_column(String(50))  # per hour, per item...
    valid_from: Mapped[date | None] = mapped_column(Date)
    valid_until: Mapped[date | None] = mapped_column(Date)

    service = relationship("Service", back_populates="prices")
