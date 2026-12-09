"""PQI — Premium Quality Index.

Rules from the master prompt:
- Never assign a score when evidence is insufficient (score is None).
- Missing evidence is NOT low quality: dimensions without evidence are left out and weights are renormalized,
  but only when enough of the total weight is covered.
- Popularity never replaces competence: volume only affects confidence, never the score itself.
"""
from dataclasses import dataclass
from datetime import datetime, timezone

from app.models.enums import ConfidenceLevel, PQIDimension, PQITier
from app.quality.evidence import ConfidenceResult, _recency_weight, compute_evidence_confidence
from app.quality.types import EvidenceItem, Methodology


@dataclass(frozen=True)
class PQIResult:
    score: float | None
    tier: PQITier
    dimension_scores: dict[str, float | None]
    weights_used: dict[str, float]
    weight_coverage: float
    confidence: ConfidenceResult
    recommendable: bool
    reasons: list[str]
    methodology_version: str


def tier_for(score: float | None) -> PQITier:
    if score is None:
        return PQITier.insufficient_evidence
    if score >= 90:
        return PQITier.elite
    if score >= 80:
        return PQITier.premium
    if score >= 70:
        return PQITier.approved
    return PQITier.not_eligible


def compute_pqi(items: list[EvidenceItem], method: Methodology, now: datetime | None = None) -> PQIResult:
    now = now or datetime.now(timezone.utc)
    confidence = compute_evidence_confidence(items, method, now)
    reasons = list(confidence.reasons)

    dim_scores: dict[PQIDimension, float | None] = {}
    for dim in method.weights:
        scored = [i for i in items if i.dimension is dim and i.value is not None]
        if not scored:
            dim_scores[dim] = None
            continue
        w = [i.reliability * _recency_weight(i.observed_at, now, method.recency_half_life_days) for i in scored]
        total_w = sum(w)
        dim_scores[dim] = (sum(wi * i.value for wi, i in zip(w, scored)) / total_w) if total_w > 0 else None

    coverage = sum(method.weights[d] for d, s in dim_scores.items() if s is not None)
    missing = [d.value for d, s in dim_scores.items() if s is None]
    if missing:
        reasons.append(f"No evidence yet for: {', '.join(missing)} (not counted as low quality).")

    score: float | None = None
    weights_used: dict[str, float] = {}
    if confidence.level is ConfidenceLevel.insufficient:
        reasons.append("Score withheld: evidence confidence is insufficient.")
    elif coverage + 1e-9 < method.min_weight_coverage:
        reasons.append(f"Score withheld: evidence covers {coverage:.0%} of the methodology; "
                       f"{method.min_weight_coverage:.0%} required.")
    else:
        weights_used = {d.value: method.weights[d] / coverage for d, s in dim_scores.items() if s is not None}
        score = round(sum(weights_used[d.value] * s for d, s in dim_scores.items() if s is not None), 1)

    tier = tier_for(score)
    recommendable = (
        tier in (PQITier.elite, PQITier.premium, PQITier.approved)
        and confidence.level in (ConfidenceLevel.high, ConfidenceLevel.medium)
    )
    if score is not None and not recommendable and tier is not PQITier.not_eligible:
        reasons.append("Not used for premium recommendations until evidence confidence is at least medium.")

    return PQIResult(
        score=score,
        tier=tier,
        dimension_scores={d.value: (round(s, 1) if s is not None else None) for d, s in dim_scores.items()},
        weights_used={k: round(v, 4) for k, v in weights_used.items()},
        weight_coverage=round(coverage, 4),
        confidence=confidence,
        recommendable=recommendable,
        reasons=reasons,
        methodology_version=method.version,
    )
