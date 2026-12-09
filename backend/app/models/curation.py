import uuid
from datetime import date

from sqlalchemy import Date, Enum, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, Timestamps, UUIDPk
import enum


class CandidateStatus(str, enum.Enum):
    candidate = "candidate"
    withdrawn = "withdrawn"


class VisitType(str, enum.Enum):
    mystery = "mystery"
    announced = "announced"


class ListEntry(UUIDPk, Timestamps, Base):
    """A nominated candidate for a curated best-of list. Selection itself is never manual: see services/curation."""
    __tablename__ = "list_entry"
    __table_args__ = (UniqueConstraint("list_key", "place_id", name="uq_list_entry_place"),)

    list_key: Mapped[str] = mapped_column(String(40), index=True)
    place_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("place.id", ondelete="CASCADE"), index=True)
    status: Mapped[CandidateStatus] = mapped_column(Enum(CandidateStatus, name="candidate_status"),
                                                    default=CandidateStatus.candidate)
    nomination_reason: Mapped[str] = mapped_column(Text)
    signals: Mapped[list] = mapped_column(JSONB, default=list)  # [{label, url}]
    added_by_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("app_user.id", ondelete="SET NULL"))

    place = relationship("Place")


class Inspection(UUIDPk, Timestamps, Base):
    __tablename__ = "inspection"

    place_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("place.id", ondelete="CASCADE"), index=True)
    list_key: Mapped[str] = mapped_column(String(40))
    checklist_version: Mapped[str] = mapped_column(String(20))
    assessor_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("app_user.id", ondelete="SET NULL"))
    visited_at: Mapped[date] = mapped_column(Date)
    visit_type: Mapped[VisitType] = mapped_column(Enum(VisitType, name="visit_type"))
    answers: Mapped[dict] = mapped_column(JSONB, default=dict)
    notes: Mapped[str | None] = mapped_column(Text)

    assessor = relationship("User")
