"""Batch serializers that assemble PlaceSummary / PlaceDetail with few queries."""
import uuid

from geoalchemy2 import Geometry
from sqlalchemy import cast, func, select
from sqlalchemy.orm import Session, selectinload

from app.models import (Category, DataSource, EvidenceConfidence, Place, PQIScore, Service, Verification)
from app.models.enums import ConfidenceLevel, VerificationStatus, VerificationType
from app.schemas.places import PlaceDetail, PlaceSummary, SourceOut
from app.schemas.quality import ConfidenceOut, PQIOut, QualityOut, VerificationOut


def summaries(db: Session, places: list[Place], distances: dict | None = None,
              include_published: bool = False) -> list[PlaceSummary]:
    if not places:
        return []
    ids = [p.id for p in places]
    pqi = {s.place_id: s for s in db.scalars(select(PQIScore).where(PQIScore.place_id.in_(ids), PQIScore.is_current))}
    conf = {c.place_id: c for c in db.scalars(select(EvidenceConfidence).where(
        EvidenceConfidence.place_id.in_(ids), EvidenceConfidence.is_current))}
    verified = set(db.scalars(select(Verification.place_id).where(
        Verification.place_id.in_(ids), Verification.verification_type == VerificationType.business_identity,
        Verification.status == VerificationStatus.verified)))
    geom = cast(Place.location, Geometry)
    coords = {r[0]: (r[1], r[2]) for r in db.execute(
        select(Place.id, func.ST_Y(geom), func.ST_X(geom)).where(Place.id.in_(ids), Place.location.is_not(None)))}
    cats = {c.id: c.slug for c in db.scalars(select(Category))}
    out = []
    for p in places:
        s, c = pqi.get(p.id), conf.get(p.id)
        lat, lng = coords.get(p.id, (None, None))
        out.append(PlaceSummary(
            id=p.id, name=p.name, slug=p.slug, category_slug=cats.get(p.category_id, ""), subtype=p.subtype, city=p.city,
            street_address=p.street_address, lat=lat, lng=lng, info_status=p.info_status,
            identity_verified=p.id in verified,
            pqi_score=s.score if s else None, pqi_tier=s.tier if s else PQITier_insufficient(),
            confidence=c.level if c else ConfidenceLevel.insufficient,
            distance_m=round(distances[p.id], 1) if distances and p.id in distances else None,
            is_published=p.is_published if include_published else None,
        ))
    return out


def PQITier_insufficient():  # noqa: N802
    from app.models.enums import PQITier
    return PQITier.insufficient_evidence


def quality_out(db: Session, place_id: uuid.UUID) -> QualityOut:
    from app.models.enums import ConfidenceLevel as CL
    pqi = db.scalar(select(PQIScore).where(PQIScore.place_id == place_id, PQIScore.is_current))
    conf = db.scalar(select(EvidenceConfidence).where(EvidenceConfidence.place_id == place_id,
                                                      EvidenceConfidence.is_current))
    if pqi is None:
        note = "not_assessed"
    elif pqi.score is None:
        note = "insufficient_evidence"
    elif conf and conf.level in (CL.low, CL.insufficient):
        note = "limited_evidence"
    else:
        note = "assessed"
    return QualityOut(place_id=place_id, pqi=PQIOut.model_validate(pqi) if pqi else None,
                      confidence=ConfidenceOut.model_validate(conf) if conf else None, note=note)


def detail(db: Session, place: Place, include_published: bool = False) -> PlaceDetail:
    summary = summaries(db, [place], include_published=include_published)[0]
    services = db.scalars(select(Service).where(Service.place_id == place.id)
                          .options(selectinload(Service.prices))).all()
    src = db.get(DataSource, place.data_source_id) if place.data_source_id else None
    verifs = db.scalars(select(Verification).where(Verification.place_id == place.id)
                        .order_by(Verification.created_at.desc())).all()
    return PlaceDetail(
        **summary.model_dump(),
        description_i18n=place.description_i18n or {}, phone=place.phone, website=place.website,
        postal_code=place.postal_code, org_number=place.org_number, opening_hours=place.opening_hours,
        source=SourceOut(name=src.name, url=(place.notes_internal if place.external_ref and place.notes_internal else src.url)) if src else None,
        collected_at=place.collected_at, last_verified_at=place.last_verified_at,
        services=services, quality=quality_out(db, place.id),
        verifications=[VerificationOut.model_validate(v) for v in verifs],
    )
