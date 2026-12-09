from dataclasses import dataclass, field
from datetime import datetime

from app.models.enums import PQIDimension, SourceKind


@dataclass(frozen=True)
class EvidenceItem:
    """One normalized piece of evidence about a place.

    value: 0..100 quality signal for `dimension`, or None if the item only proves existence/identity.
    reliability: 0..1 reliability of the source that produced it.
    """
    source_id: str
    source_kind: SourceKind
    reliability: float
    observed_at: datetime
    dimension: PQIDimension | None = None
    value: float | None = None
    is_verified_experience: bool = False

    def __post_init__(self) -> None:
        if not 0.0 <= self.reliability <= 1.0:
            raise ValueError("reliability must be within 0..1")
        if self.value is not None and not 0.0 <= self.value <= 100.0:
            raise ValueError("value must be within 0..100")


@dataclass(frozen=True)
class Methodology:
    """Category-specific methodology (principle 17). Defaults = master prompt section 6."""
    version: str = "1.0"
    weights: dict[PQIDimension, float] = field(default_factory=lambda: {
        PQIDimension.customer_satisfaction: 0.30,
        PQIDimension.service_quality: 0.25,
        PQIDimension.trust_verification: 0.20,
        PQIDimension.consistency: 0.15,
        PQIDimension.facilities_experience: 0.10,
    })
    min_weight_coverage: float = 0.70       # share of weight that must have evidence before scoring
    min_evidence_items: int = 3
    target_verified_experiences: int = 30   # volume at which the volume factor saturates
    recency_half_life_days: float = 365.0

    def __post_init__(self) -> None:
        total = sum(self.weights.values())
        if abs(total - 1.0) > 1e-6:
            raise ValueError(f"PQI weights must sum to 1.0, got {total}")

    @classmethod
    def from_category_config(cls, cfg: dict | None, version: str = "1.0") -> "Methodology":
        if not cfg:
            return cls(version=version)
        weights = {PQIDimension(k): float(v) for k, v in cfg.get("weights", {}).items()} or cls().weights
        rest = {k: v for k, v in cfg.items() if k != "weights"}
        return cls(version=version, weights=weights, **rest)
