"""Turns stored facts (reviews, verifications) into normalized EvidenceItems."""
import uuid
from collections import defaultdict
from statistics import pstdev

from sqlalchemy import select
from sqlalchemy.orm import Session

from datetime import datetime, time, timezone

from app.models import DataSource, Inspection, Review, Verification
from app.models.curation import VisitType
from app.quality.checklists import CHECKLISTS, answer_value
from app.models.enums import PQIDimension, ReviewStatus, SourceKind, VerificationStatus, VerificationType
from app.quality.types import EvidenceItem

TRUST_TYPES = {VerificationType.business_identity, VerificationType.ownership,
               VerificationType.service, VerificationType.qualification}


def _rating_to_value(r: float) -> float:
    return (r - 1) / 4 * 100  # 1..5 stars -> 0..100


def gather_evidence(db: Session, place_id: uuid.UUID) -> list[EvidenceItem]:
    items: list[EvidenceItem] = []
    sources = {s.id: s for s in db.scalars(select(DataSource))}

    reviews = db.scalars(select(Review).where(Review.place_id == place_id,
                                              Review.status == ReviewStatus.published)).all()
    for r in reviews:
        base = 0.8 if r.is_verified_experience else 0.4
        rel = base * (r.authenticity_score if r.authenticity_score is not None else 1.0)
        if r.data_source_id and r.data_source_id in sources:
            rel = min(rel, sources[r.data_source_id].reliability)
        common = dict(source_id=f"review:{r.id}", source_kind=SourceKind.customer, reliability=rel,
                      observed_at=r.created_at, is_verified_experience=r.is_verified_experience)
        items.append(EvidenceItem(dimension=PQIDimension.customer_satisfaction,
                                  value=_rating_to_value(r.rating), **common))
        for dim, val in (r.dimension_ratings or {}).items():
            if dim in PQIDimension.__members__ and dim not in ("customer_satisfaction", "consistency",
                                                               "trust_verification"):
                items.append(EvidenceItem(dimension=PQIDimension(dim), value=_rating_to_value(float(val)),
                                          **{**common, "is_verified_experience": False}))

    # Consistency: stability of quarterly average ratings (needs >= 2 quarters of data)
    by_quarter: dict[tuple[int, int], list[int]] = defaultdict(list)
    for r in reviews:
        by_quarter[(r.created_at.year, (r.created_at.month - 1) // 3)].append(r.rating)
    if len(by_quarter) >= 2:
        means = [sum(v) / len(v) for v in by_quarter.values()]
        items.append(EvidenceItem(source_id="derived:consistency", source_kind=SourceKind.platform_verified,
                                  reliability=0.7, observed_at=max(r.created_at for r in reviews),
                                  dimension=PQIDimension.consistency,
                                  value=max(0.0, 100 - 25 * pstdev(means))))

    # Trust & verification: share of key verification types confirmed
    verifs = db.scalars(select(Verification).where(Verification.place_id == place_id,
                                                   Verification.status == VerificationStatus.verified)).all()
    if verifs:
        verified_types = {v.verification_type for v in verifs} & TRUST_TYPES
        latest = max(v.decided_at or v.updated_at for v in verifs)
        items.append(EvidenceItem(source_id="derived:verifications", source_kind=SourceKind.official_registry,
                                  reliability=0.9, observed_at=latest, dimension=PQIDimension.trust_verification,
                                  value=100 * len(verified_types) / len(TRUST_TYPES)))
    # On-site / mystery inspections: one evidence item per dimension per visit (assessor never scores customers' satisfaction)
    for insp in db.scalars(select(Inspection).where(Inspection.place_id == place_id)).all():
        checklist = CHECKLISTS.get(insp.list_key)
        if checklist is None:
            continue
        per_dim: dict[PQIDimension, list[float]] = defaultdict(list)
        for item_id, item in checklist.items().items():
            v = answer_value(item, (insp.answers or {}).get(item_id))
            if v is not None:
                per_dim[item.dimension].append(v)
        observed = datetime.combine(insp.visited_at, time(12), tzinfo=timezone.utc)
        rel = 0.9 if insp.visit_type is VisitType.mystery else 0.8
        for dim, vals in per_dim.items():
            if len(vals) >= 2:  # a single answer is too thin to stand for a whole dimension
                items.append(EvidenceItem(source_id=f"inspection:{insp.id}:{dim.value}",
                                          source_kind=SourceKind.platform_verified, reliability=rel,
                                          observed_at=observed, dimension=dim, value=sum(vals) / len(vals)))
    return items
