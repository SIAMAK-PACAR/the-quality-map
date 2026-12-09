import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, Timestamps, UUIDPk
from app.models.enums import UserRole, VerificationStatus


class User(UUIDPk, Timestamps, Base):
    __tablename__ = "app_user"

    email: Mapped[str] = mapped_column(String(320), unique=True)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    display_name: Mapped[str | None] = mapped_column(String(120))
    role: Mapped[UserRole] = mapped_column(Enum(UserRole, name="user_role"), default=UserRole.user)
    locale: Mapped[str] = mapped_column(String(5), default="sv")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # GDPR erasure marker


class BusinessAccount(UUIDPk, Timestamps, Base):
    """A user's authorized claim to represent a Place. Claiming never affects PQI."""
    __tablename__ = "business_account"
    __table_args__ = (UniqueConstraint("user_id", "place_id"),)

    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("app_user.id", ondelete="CASCADE"), index=True)
    place_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("place.id", ondelete="CASCADE"), index=True)
    role_title: Mapped[str | None] = mapped_column(String(100))
    authorization_status: Mapped[VerificationStatus] = mapped_column(
        Enum(VerificationStatus, name="verification_status"), default=VerificationStatus.pending
    )

    user = relationship("User")
    place = relationship("Place")
