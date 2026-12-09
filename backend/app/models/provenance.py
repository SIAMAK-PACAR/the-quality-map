"""Section 12: every important fact carries source, collection date, status, confidence, last update."""
import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, declared_attr, mapped_column

from app.models.enums import ConfidenceLevel, InfoStatus


class Provenance:
    @declared_attr
    def data_source_id(cls) -> Mapped[uuid.UUID | None]:
        return mapped_column(UUID(as_uuid=True), ForeignKey("data_source.id", ondelete="SET NULL"), index=True)

    collected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    info_status: Mapped[InfoStatus] = mapped_column(
        Enum(InfoStatus, name="info_status"), default=InfoStatus.unverified
    )
    info_confidence: Mapped[ConfidenceLevel] = mapped_column(
        Enum(ConfidenceLevel, name="confidence_level"), default=ConfidenceLevel.low
    )
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
