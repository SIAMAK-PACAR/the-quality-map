from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.places import AdvisorIn, AdvisorOut, PlaceSummary
from app.services.advisor import AdvisorUnavailable, ask

router = APIRouter(tags=["advisor"])


@router.post("/advisor/ask", response_model=AdvisorOut)
def advisor_ask(body: AdvisorIn, db: Session = Depends(get_db)):
    try:
        answer, places = ask(db, body.question, body.locale, body.lat, body.lng)
    except AdvisorUnavailable as exc:
        raise HTTPException(503, str(exc))
    return AdvisorOut(answer=answer, places=[PlaceSummary(**p.model_dump(include=set(PlaceSummary.model_fields)))
                                             for p in places])
