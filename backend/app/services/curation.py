"""Best-of lists. Selection is computed, never set by hand: a candidate is selected only when its current PQI is
recommendable (tier >= approved AND evidence confidence >= medium). Max 10 per list, ranked by score."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import EvidenceConfidence, Inspection, ListEntry, Place, PQIScore
from app.models.curation import CandidateStatus
from app.models.enums import ConfidenceLevel, PQITier
from app.quality.checklists import CHECKLISTS, LISTS, answer_value
from app.services.places import summaries

MAX_SELECTED = 10
OK_TIERS = (PQITier.elite, PQITier.premium, PQITier.approved)
OK_CONF = (ConfidenceLevel.high, ConfidenceLevel.medium)


def selected_rows(db: Session, key: str):
    return db.execute(
        select(Place, PQIScore, EvidenceConfidence)
        .join(ListEntry, (ListEntry.place_id == Place.id) & (ListEntry.list_key == key)
              & (ListEntry.status == CandidateStatus.candidate))
        .join(PQIScore, (PQIScore.place_id == Place.id) & PQIScore.is_current)
        .join(EvidenceConfidence, (EvidenceConfidence.place_id == Place.id) & EvidenceConfidence.is_current)
        .where(Place.is_published, PQIScore.tier.in_(OK_TIERS), EvidenceConfidence.level.in_(OK_CONF))
        .order_by(PQIScore.score.desc(), EvidenceConfidence.value.desc()).limit(MAX_SELECTED)).all()


def candidate_count(db: Session, key: str) -> int:
    return db.scalar(select(func.count()).select_from(ListEntry).where(
        ListEntry.list_key == key, ListEntry.status == CandidateStatus.candidate)) or 0


def highlights(db: Session, place_id, key: str, locale: str) -> list[str]:
    insp = db.scalar(select(Inspection).where(Inspection.place_id == place_id, Inspection.list_key == key)
                     .order_by(Inspection.visited_at.desc(), Inspection.created_at.desc()))
    if not insp or key not in CHECKLISTS:
        return []
    out = []
    for item_id, item in CHECKLISTS[key].items().items():
        if item.kind == "scale" and answer_value(item, (insp.answers or {}).get(item_id)) == 100.0:
            out.append(item.sv if locale == "sv" else item.en)
    return out[:5]


def list_summary(db: Session, key: str) -> dict:
    meta = LISTS[key]
    return {"key": key, "title_i18n": {"sv": meta["sv"], "en": meta["en"]},
            "description_i18n": {"sv": meta["dsv"], "en": meta["den"]}, "category_slug": meta["category"],
            "selected_count": len(selected_rows(db, key)), "candidate_count": candidate_count(db, key)}


def list_detail(db: Session, key: str, locale: str) -> dict:
    rows = selected_rows(db, key)
    sums = {s.id: s for s in summaries(db, [r[0] for r in rows])}
    selected = []
    for rank, (place, pqi, conf) in enumerate(rows, start=1):
        selected.append({**sums[place.id].model_dump(), "rank": rank, "assessed_at": pqi.calculated_at,
                         "dimension_scores": pqi.dimension_scores, "confidence_value": conf.value,
                         "highlights": highlights(db, place.id, key, locale)})
    summary = list_summary(db, key)
    summary.pop("selected_count")
    return {**summary, "updated_at": max((s["assessed_at"] for s in selected), default=None), "selected": selected}
