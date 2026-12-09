import uuid

from sqlalchemy import Boolean, ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, Timestamps, UUIDPk


class Category(UUIDPk, Timestamps, Base):
    __tablename__ = "category"

    slug: Mapped[str] = mapped_column(String(100), unique=True)
    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("category.id", ondelete="SET NULL")
    )
    name_i18n: Mapped[dict] = mapped_column(JSONB, default=dict)  # {"sv": "...", "en": "..."}
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    # Category-specific methodology (principle 17): PQI weights + evidence rules
    pqi_weights: Mapped[dict | None] = mapped_column(JSONB)
    methodology_version: Mapped[str] = mapped_column(String(20), default="1.0")

    parent: Mapped["Category | None"] = relationship(remote_side="Category.id")
