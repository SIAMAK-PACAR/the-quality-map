"""End-to-end: nominate -> on-site checklist -> QR-verified customer feedback -> computed selection."""
from datetime import date

from app.models.enums import UserRole
from app.quality.checklists import CHECKLISTS, LISTS, answer_value
from tests.conftest import make_place, make_user

WORDS = ["lacken", "fälgarna", "interiören", "rutorna", "detaljerna", "dörrkarmarna", "emblemen", "plasten",
         "mattorna", "lyktorna", "takboxen", "sätena", "ratten", "instrumentbrädan"]


def full_marks(key: str) -> dict:
    return {i: (True if it.kind == "yesno" else 5) for i, it in CHECKLISTS[key].items().items()}


def test_checklists_cover_every_list_and_never_score_customer_satisfaction():
    assert set(CHECKLISTS) == set(LISTS)
    for c in CHECKLISTS.values():
        dims = {it.dimension.value for it in c.items().values()}
        assert "customer_satisfaction" not in dims
        assert {"service_quality", "trust_verification"} <= dims


def test_answer_normalization():
    it = CHECKLISTS["carwash"].items()
    assert answer_value(it["paint_result"], 5) == 100 and answer_value(it["paint_result"], 1) == 0
    assert answer_value(it["paint_result"], 7) is None and answer_value(it["paint_result"], None) is None
    assert answer_value(it["prewash"], True) == 100 and answer_value(it["prewash"], False) == 0


def test_inspection_validation(client, db):
    _, staff = make_user(db, UserRole.assessor, "a@example.com")
    p = make_place(db, "Validera Tvätt")
    url = f"/api/v1/admin/places/{p.id}/inspections"
    base = {"list_key": "carwash", "visited_at": str(date.today()), "visit_type": "mystery"}
    assert client.post(url, json={**base, "answers": {"nope": 3}}, headers=staff).status_code == 422
    assert client.post(url, json={**base, "answers": {"prewash": 4}}, headers=staff).status_code == 422
    assert client.post(url, json={**base, "answers": {"paint_result": 9}}, headers=staff).status_code == 422
    assert client.post(url, json={**base, "answers": {"paint_result": None}}, headers=staff).status_code == 422
    assert client.post(url, json={**base, "visited_at": "2999-01-01", "answers": {"paint_result": 4}},
                       headers=staff).status_code == 422
    _, user = make_user(db, UserRole.user, "x@example.com")
    assert client.post(url, json={**base, "answers": {"paint_result": 4}}, headers=user).status_code == 403


def test_best_of_flow(client, db):
    _, staff = make_user(db, UserRole.admin, "staff@example.com")
    p = make_place(db, "Glans Detailing")

    # nominated, but nothing is selected without evidence
    r = client.post("/api/v1/admin/lists/carwash/candidates",
                    json={"place_id": str(p.id), "nomination_reason": "Certified coating installer",
                          "signals": [{"label": "Installer list", "url": "https://example.org"}]}, headers=staff)
    assert r.status_code == 201 and r.json()["selected"] is False
    lst = client.get("/api/v1/lists/carwash").json()
    assert lst["selected"] == [] and lst["candidate_count"] >= 1
    assert all("Glans" not in str(x) for x in client.get("/api/v1/lists").json())  # candidates never named publicly

    # on-site inspection alone is not enough: customer satisfaction must come from customers
    r = client.post(f"/api/v1/admin/places/{p.id}/inspections",
                    json={"list_key": "carwash", "visited_at": str(date.today()), "visit_type": "mystery",
                          "answers": full_marks("carwash"), "notes": "Excellent"}, headers=staff)
    assert r.status_code == 201, r.text
    assert r.json()["assessment"]["score"] is None

    # verified customers via the in-store QR link
    token = client.get(f"/api/v1/admin/places/{p.id}/feedback-link", headers=staff).json()["token"]
    assert client.get(f"/api/v1/feedback/{token}").json()["place"]["name"] == "Glans Detailing"
    assert client.get("/api/v1/feedback/not-a-token").status_code == 404
    review_ids = []
    for i, w in enumerate(WORDS):
        _, h = make_user(db, UserRole.user, f"c{i}@example.com")
        body = f"Kund {i}: de tog hand om {w} med stor noggrannhet och förklarade allt de gjorde, nöjd."
        res = client.post(f"/api/v1/feedback/{token}", json={"rating": 5, "body": body}, headers=h)
        assert res.status_code == 201, res.text
        assert res.json()["is_verified_experience"] is True
        review_ids.append(res.json()["id"])
    for rid in review_ids:
        assert client.post(f"/api/v1/admin/reviews/{rid}/moderate", json={"status": "published"},
                           headers=staff).status_code == 200

    res = client.post(f"/api/v1/admin/places/{p.id}/assessments", headers=staff).json()
    assert res["score"] is not None and res["recommendable"] is True, res

    lst = client.get("/api/v1/lists/carwash?locale=sv").json()
    assert [e["name"] for e in lst["selected"]] == ["Glans Detailing"]
    top = lst["selected"][0]
    assert top["rank"] == 1 and top["highlights"] and top["confidence"] in ("high", "medium")

    # withdrawing a candidate removes it from the public list
    entry = client.get("/api/v1/admin/lists/carwash/candidates", headers=staff).json()
    eid = next(e["entry_id"] for e in entry if e["place"]["name"] == "Glans Detailing")
    assert client.patch(f"/api/v1/admin/candidates/{eid}", json={"status": "withdrawn"}, headers=staff).status_code == 200
    assert client.get("/api/v1/lists/carwash").json()["selected"] == []


def test_candidate_import_is_sourced_and_idempotent(db, tmp_path):
    import json

    from sqlalchemy import select

    from app.models import Category, ListEntry, Place
    from app.services.candidate_import import import_candidates
    if db.scalar(select(Category).where(Category.slug == "automotive")) is None:
        db.add(Category(slug="automotive", name_i18n={"en": "Auto"}, is_active=True))
        db.flush()
    rows = [{"name": "Importtvätt Test AB", "subtype": "car_wash", "street_address": "Testv 1",
             "nomination_reason": "Listed as certified installer", "source_name": "Example",
             "source_url": "https://example.org/a", "signals": [{"label": "Installer", "url": "https://example.org/b"},
                                                                 {"label": "no url"}]},
            {"name": "Utan Källa", "nomination_reason": "x"}]  # no source -> must be skipped
    (tmp_path / "carwash.json").write_text(json.dumps(rows))
    first = import_candidates(db, tmp_path)
    assert first["entries_added"] == 1 and first["skipped"] == 1
    again = import_candidates(db, tmp_path)
    assert again["entries_added"] == 0 and again["places_created"] == 0
    place = db.scalar(select(Place).where(Place.name == "Importtvätt Test AB"))
    assert place.subtype == "car_wash" and place.info_status.value == "public_source"
    entry = db.scalar(select(ListEntry).where(ListEntry.place_id == place.id))
    assert entry.signals == [{"label": "Installer", "url": "https://example.org/b"}]
