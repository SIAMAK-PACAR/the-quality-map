"""Evidence Confidence — separate from PQI. Says how strong and complete the evidence is, not how good the place is."""
import math
from dataclasses import dataclass
from datetime import datetime, timezone
from statistics import pstdev

from app.models.enums import ConfidenceLevel, SourceKind
from app.quality.types import EvidenceItem, Methodology

FACTOR_WEIGHTS = {
    "source_reliability": 0.25,
    "source_diversity": 0.15,
    "recency": 0.15,
    "verified_volume": 0.20,
    "consistency": 0.10,
    "category_suitability": 0.15,
}
# A business vouching for itself is not independent evidence.
INDEPENDENT_KINDS = {k for k in SourceKind if k is not SourceKind.business}


@dataclass(frozen=True)
class ConfidenceResult:
    level: ConfidenceLevel
    value: float
    factors: dict[str, float]
    reasons: list[str]


def _recency_weight(observed_at: datetime, now: datetime, half_life_days: float) -> float:
    age_days = max(0.0, (now - observed_at).total_seconds() / 86400)
    return 0.5 ** (age_days / half_life_days)


def compute_evidence_confidence(
    items: list[EvidenceItem], method: Methodology, now: datetime | None = None
) -> ConfidenceResult:
    now = now or datetime.now(timezone.utc)
    reasons: list[str] = []

    if len(items) < method.min_evidence_items:
        reasons.append(f"Only {len(items)} evidence item(s); at least {method.min_evidence_items} required.")
        return ConfidenceResult(ConfidenceLevel.insufficient, 0.0, {}, reasons)
    if not any(i.source_kind in INDEPENDENT_KINDS for i in items):
        reasons.append("No independent source; business-submitted information alone cannot ground a score.")
        return ConfidenceResult(ConfidenceLevel.insufficient, 0.0, {}, reasons)

    reliability = sum(i.reliability for i in items) / len(items)
    diversity = min(1.0, len({i.source_kind for i in items}) / 4)
    recency = sum(_recency_weight(i.observed_at, now, method.recency_half_life_days) for i in items) / len(items)

    n_verified = sum(1 for i in items if i.is_verified_experience)
    volume = min(1.0, math.log1p(n_verified) / math.log1p(method.target_verified_experiences))

    values = [i.value for i in items if i.value is not None]
    consistency = max(0.0, 1.0 - pstdev(values) / 50) if len(values) >= 2 else 0.0

    covered = {i.dimension for i in items if i.dimension is not None and i.value is not None}
    suitability = sum(w for d, w in method.weights.items() if d in covered)

    factors = {
        "source_reliability": reliability,
        "source_diversity": diversity,
        "recency": recency,
        "verified_volume": volume,
        "consistency": consistency,
        "category_suitability": suitability,
    }
    value = sum(FACTOR_WEIGHTS[k] * v for k, v in factors.items())

    if value >= 0.75:
        level = ConfidenceLevel.high
    elif value >= 0.55:
        level = ConfidenceLevel.medium
    elif value >= 0.35:
        level = ConfidenceLevel.low
    else:
        level = ConfidenceLevel.insufficient
        reasons.append("Combined evidence strength is below the minimum threshold.")

    return ConfidenceResult(level, round(value, 4), {k: round(v, 4) for k, v in factors.items()}, reasons)
