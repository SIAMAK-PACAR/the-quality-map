"""AI Quality Advisor: an LLM that may ONLY answer from platform data obtained through tool calls."""
import json
import uuid

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Place
from app.models.enums import PQITier
from app.services.places import detail

SYSTEM = """You are the AI Quality Advisor of The Quality Map, an independent quality & trust authority in {city}.
Hard rules:
- Use ONLY facts returned by your tools. Never invent businesses, services, prices, credentials, opening hours,
  availability, reviews or scores. If the tools return nothing useful, say so plainly.
- Always mention a place's PQI score together with its evidence confidence. "insufficient_evidence" means no score
  was assigned yet — it is NOT a sign of low quality; say that if relevant.
- Distinguish verified facts from unverified/public-source information using each field's info_status.
- Prefer places whose tier is elite/premium/approved with high/medium confidence; never call a place "the best"
  unless its data supports it.
- Be concise (max ~150 words). Answer in the user's language: {lang}.
"""

TOOLS = [
    {"name": "search_places",
     "description": "Search published places on The Quality Map. Returns id, name, category, address, PQI score/tier, "
                    "evidence confidence, identity verification and distance.",
     "input_schema": {"type": "object", "properties": {
         "query": {"type": "string", "description": "free text, e.g. 'BMW specialist' or a name"},
         "category": {"type": "string", "enum": ["automotive", "beauty", "restaurants", "hotels"]},
         "min_tier": {"type": "string", "enum": ["elite", "premium", "approved"]},
         "near_user": {"type": "boolean", "description": "sort by distance from the user, if location is known"}}}},
    {"name": "get_place_details",
     "description": "Full profile of one place: services (confirmed or not), prices, verification items, "
                    "PQI dimension scores, evidence confidence factors and sources.",
     "input_schema": {"type": "object", "properties": {"place_id": {"type": "string"}}, "required": ["place_id"]}},
]


class AdvisorUnavailable(Exception):
    pass


def _run_tool(db: Session, name: str, args: dict, lat, lng, seen: dict) -> dict | list:
    from app.api.public import search_places  # local import avoids a cycle
    if name == "search_places":
        tier = PQITier(args["min_tier"]) if args.get("min_tier") else None
        use_geo = bool(args.get("near_user") and lat is not None and lng is not None)
        results = search_places(q=args.get("query") or None, category=args.get("category"), min_tier=tier,
                                lat=lat if use_geo else None, lng=lng if use_geo else None, radius_m=15000,
                                limit=12, offset=0, db=db)
        if not results and args.get("query"):  # retry without free text, same filters
            results = search_places(q=None, category=args.get("category"), min_tier=tier,
                                    lat=lat if use_geo else None, lng=lng if use_geo else None, radius_m=15000,
                                    limit=12, offset=0, db=db)
        for r in results:
            seen[str(r.id)] = r
        return [r.model_dump(mode="json") for r in results]
    if name == "get_place_details":
        try:
            place = db.get(Place, uuid.UUID(args["place_id"]))
        except (ValueError, KeyError):
            return {"error": "invalid place_id"}
        if place is None or not place.is_published:
            return {"error": "not found"}
        d = detail(db, place)
        seen[str(d.id)] = d
        return d.model_dump(mode="json", exclude={"description_i18n"})
    return {"error": f"unknown tool {name}"}


def ask(db: Session, question: str, locale: str, lat: float | None, lng: float | None,
        client: httpx.Client | None = None) -> tuple[str, list]:
    if not settings.anthropic_api_key:
        raise AdvisorUnavailable("AI advisor is not configured")
    client = client or httpx.Client(timeout=60)
    lang = {"sv": "Swedish", "en": "English"}.get(locale, "Swedish")
    messages: list[dict] = [{"role": "user", "content": question}]
    seen: dict = {}
    for _ in range(5):
        resp = client.post("https://api.anthropic.com/v1/messages",
                           headers={"x-api-key": settings.anthropic_api_key, "anthropic-version": "2023-06-01"},
                           json={"model": settings.advisor_model, "max_tokens": 800,
                                 "system": SYSTEM.format(city="Helsingborg, Sweden", lang=lang),
                                 "tools": TOOLS, "messages": messages})
        if resp.status_code >= 400:
            raise AdvisorUnavailable(f"AI provider error {resp.status_code}")
        data = resp.json()
        messages.append({"role": "assistant", "content": data["content"]})
        tool_uses = [b for b in data["content"] if b.get("type") == "tool_use"]
        if not tool_uses:
            text = "".join(b.get("text", "") for b in data["content"] if b.get("type") == "text").strip()
            # only return places the model actually retrieved AND named in its answer
            named = [p for p in seen.values() if p.name.lower() in text.lower()]
            return text, named[:6]
        messages.append({"role": "user", "content": [
            {"type": "tool_result", "tool_use_id": t["id"],
             "content": json.dumps(_run_tool(db, t["name"], t.get("input") or {}, lat, lng, seen), default=str)}
            for t in tool_uses]})
    raise AdvisorUnavailable("advisor did not finish")
