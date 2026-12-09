import dataclasses
import uuid
from datetime import datetime, timezone

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models import (AssessmentRun, AuditLog, Category, EvidenceConfidence, Place, PQIScore, PQIScoreHistory,
                        QualityPassport, QualityPassportItem)
from app.models.enums import AssessmentStatus, AssessmentTrigger, InfoStatus, PassportItemType
from app.quality.pqi import PQIResult, compute_pqi
from app.quality.types import Methodology
from app.services.evidence_gathering import gather_evidence


def methodology_for(category: Category) -> Methodology:
    return Methodology.from_category_config(category.pqi_weights, version=category.methodology_version)


def _passport(db: Session, place_id: uuid.UUID) -> QualityPassport:
    p = db.scalar(select(QualityPassport).where(QualityPassport.place_id == place_id))
    if p is None:
        p = QualityPassport(place_id=place_id)
        db.add(p)
        db.flush()
    return p


def run_assessment(db: Session, place_id: uuid.UUID, trigger: AssessmentTrigger,
                   actor_id: uuid.UUID | None = None) -> tuple[AssessmentRun, PQIResult]:
    place = db.get(Place, place_id)
    if place is None:
        raise LookupError("place not found")
    method = methodology_for(place.category)
    run = AssessmentRun(place_id=place_id, trigger=trigger, status=AssessmentStatus.running,
                        methodology_version=method.version, started_at=datetime.now(timezone.utc),
                        initiated_by_id=actor_id)
    db.add(run)
    db.flush()
    try:
        items = gather_evidence(db, place_id)
        result = compute_pqi(items, method)
    except Exception as exc:  # record the failure, keep previous scores untouched
        run.status, run.error, run.finished_at = AssessmentStatus.failed, str(exc), datetime.now(timezone.utc)
        db.commit()
        raise

    previous = db.scalar(select(PQIScore).where(PQIScore.place_id == place_id, PQIScore.is_current))
    db.execute(update(PQIScore).where(PQIScore.place_id == place_id, PQIScore.is_current).values(is_current=False))
    db.execute(update(EvidenceConfidence).where(EvidenceConfidence.place_id == place_id,
                                                EvidenceConfidence.is_current).values(is_current=False))
    db.flush()

    score = PQIScore(place_id=place_id, assessment_run_id=run.id, score=result.score, tier=result.tier,
                     dimension_scores=result.dimension_scores, weights_used=result.weights_used,
                     methodology_version=method.version, is_current=True)
    conf = EvidenceConfidence(place_id=place_id, assessment_run_id=run.id, level=result.confidence.level,
                              value=result.confidence.value, factors=result.confidence.factors, is_current=True)
    db.add_all([score, conf])
    db.flush()

    db.add(PQIScoreHistory(place_id=place_id, pqi_score_id=score.id,
                           previous_score=previous.score if previous else None,
                           previous_tier=previous.tier if previous else None,
                           new_score=result.score, new_tier=result.tier,
                           reason=f"{trigger.value}: " + ("; ".join(result.reasons) or "recalculated")))

    passport = _passport(db, place_id)
    db.add(QualityPassportItem(
        passport_id=passport.id,
        item_type=PassportItemType.assessment,
        title_i18n={"en": "Quality assessment", "sv": "Kvalitetsbedömning"},
        detail={"score": result.score, "tier": result.tier.value,
                "confidence": result.confidence.level.value, "methodology": method.version},
        source_label="The Quality Map assessment engine",
        verification_method=f"PQI methodology v{method.version}",
        status=InfoStatus.independently_verified,
    ))

    snapshot = dataclasses.asdict(result)
    run.result_snapshot = _jsonable(snapshot)
    run.inputs_snapshot = {"evidence_items": len(items)}
    run.status, run.finished_at = AssessmentStatus.completed, datetime.now(timezone.utc)
    db.add(AuditLog(actor_id=actor_id, action="pqi.assessed", entity_type="place", entity_id=place_id,
                    payload={"run_id": str(run.id), "score": result.score, "tier": result.tier.value}))
    db.commit()
    return run, result


def _jsonable(o):
    if isinstance(o, dict):
        return {str(k.value if hasattr(k, "value") else k): _jsonable(v) for k, v in o.items()}
    if isinstance(o, list):
        return [_jsonable(v) for v in o]
    return o.value if hasattr(o, "value") else o
