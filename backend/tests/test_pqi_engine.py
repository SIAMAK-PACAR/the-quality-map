from datetime import datetime, timedelta, timezone

import pytest

from app.models.enums import ConfidenceLevel, PQIDimension as D, PQITier, SourceKind as K
from app.quality.pqi import compute_pqi, tier_for
from app.quality.types import EvidenceItem, Methodology

NOW = datetime(2026, 12, 1, tzinfo=timezone.utc)
M = Methodology()


def ev(dim, val, kind=K.customer, rel=0.8, days=30, verified=True, sid=None):
    return EvidenceItem(source_id=sid or f"{dim}-{val}-{days}", source_kind=kind, reliability=rel,
                        observed_at=NOW - timedelta(days=days), dimension=dim, value=val,
                        is_verified_experience=verified)


def strong_set(base=92):
    items = [ev(D.customer_satisfaction, base, days=d, sid=f"r{d}") for d in range(5, 200, 5)]
    items += [ev(D.service_quality, base, kind=K.platform_verified, rel=0.9, verified=False),
              ev(D.trust_verification, 100, kind=K.official_registry, rel=0.9, verified=False),
              ev(D.consistency, 95, kind=K.platform_verified, rel=0.7, verified=False),
              ev(D.facilities_experience, base, kind=K.third_party_api, rel=0.7, verified=False)]
    return items


def test_default_weights_match_master_prompt():
    assert {d.value: w for d, w in M.weights.items()} == {
        "customer_satisfaction": .30, "service_quality": .25, "trust_verification": .20,
        "consistency": .15, "facilities_experience": .10}


def test_weights_must_sum_to_one():
    with pytest.raises(ValueError):
        Methodology(weights={D.customer_satisfaction: 0.5})


@pytest.mark.parametrize("score,tier", [(None, PQITier.insufficient_evidence), (100, PQITier.elite),
                                        (90, PQITier.elite), (89.9, PQITier.premium), (80, PQITier.premium),
                                        (70, PQITier.approved), (69.9, PQITier.not_eligible)])
def test_tiers(score, tier):
    assert tier_for(score) is tier


def test_no_evidence_means_no_score():
    r = compute_pqi([], M, NOW)
    assert r.score is None and r.tier is PQITier.insufficient_evidence
    assert r.confidence.level is ConfidenceLevel.insufficient


def test_business_claims_alone_never_score():
    items = [ev(d, 100, kind=K.business, rel=1.0, verified=False) for d in D]
    r = compute_pqi(items, M, NOW)
    assert r.score is None


def test_strong_evidence_scores_elite_and_recommendable():
    r = compute_pqi(strong_set(), M, NOW)
    assert r.score is not None and r.score >= 90
    assert r.tier is PQITier.elite
    assert r.confidence.level in (ConfidenceLevel.high, ConfidenceLevel.medium)
    assert r.recommendable


def test_missing_dimension_is_not_low_quality():
    full = compute_pqi(strong_set(), M, NOW)
    partial = compute_pqi([i for i in strong_set() if i.dimension is not D.facilities_experience], M, NOW)
    assert partial.score is not None
    assert abs(partial.score - full.score) < 2  # renormalized, not dragged down
    assert partial.dimension_scores["facilities_experience"] is None


def test_too_little_coverage_withholds_score():
    items = [ev(D.customer_satisfaction, 95, days=d, sid=f"r{d}") for d in range(1, 40)]
    items.append(ev(D.trust_verification, 100, kind=K.official_registry, rel=.9, verified=False))
    r = compute_pqi(items, M, NOW)  # covers 50% of weight < 70%
    assert r.score is None and r.tier is PQITier.insufficient_evidence


def test_popularity_does_not_raise_score():
    few = strong_set(base=75)
    many = few + [ev(D.customer_satisfaction, 75, days=d % 300 + 1, sid=f"x{d}") for d in range(500)]
    a, b = compute_pqi(few, M, NOW), compute_pqi(many, M, NOW)
    assert abs(a.score - b.score) < 1.0
    assert b.confidence.factors["verified_volume"] >= a.confidence.factors["verified_volume"]


def test_old_evidence_lowers_confidence_not_score():
    fresh = compute_pqi(strong_set(), M, NOW)
    old = compute_pqi(strong_set(), M, NOW + timedelta(days=365 * 4))
    assert old.confidence.factors["recency"] < fresh.confidence.factors["recency"]
    assert old.score == fresh.score


def test_low_confidence_score_not_recommended():
    items = [ev(D.customer_satisfaction, 95, rel=.3, verified=False, days=900, sid=f"a{i}") for i in range(3)]
    items += [ev(D.service_quality, 95, rel=.3, verified=False, days=900),
              ev(D.trust_verification, 100, kind=K.public_web, rel=.3, verified=False, days=900)]
    r = compute_pqi(items, M, NOW)
    assert not r.recommendable
