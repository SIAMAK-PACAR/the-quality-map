from sqlalchemy import Enum, Float, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, Timestamps, UUIDPk
from app.models.enums import SourceKind


class DataSource(UUIDPk, Timestamps, Base):
    __tablename__ = "data_source"

    name: Mapped[str] = mapped_column(String(200), unique=True)
    kind: Mapped[SourceKind] = mapped_column(Enum(SourceKind, name="source_kind"))
    url: Mapped[str | None] = mapped_column(String(500))
    # 0..1, editorially set and audited; feeds Evidence Confidence "source reliability"
    reliability: Mapped[float] = mapped_column(Float, default=0.5)
    notes: Mapped[str | None] = mapped_column(Text)
