from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.models import PQIScore, PQIScoreHistory, Review, Verification
from app.models.enums import (AssessmentTrigger, PQITier, ReviewStatus, UserRole, VerificationStatus,
                              VerificationType)
from app.services.assessment import run_assessment
from tests.conftest import make_place, make_user


def add_evidence(db, p, reviews=25):
    now = datetime.now(timezone.utc)
    for i in range(reviews):
        u, _ = make_user(db, email=f"r{i}@example.com")
        r = Review(place_id=p.id, user_id=u.id, rating=5, is_verified_experience=True, status=ReviewStatus.published,
                   dimension_ratings={"service_quality": 5, "facilities_experience": 4})
        db.add(r)
        db.flush()
        r.created_at = now - timedelta(days=10 + i * 12)
    for t in (VerificationType.business_identity, VerificationType.ownership, VerificationType.service):
        db.add(Verification(place_id=p.id, verification_type=t, status=VerificationStatus.verified,
                            subject="test", method="test", decided_at=now))
    db.flush()


def test_unassessed_place_shows_no_score(client, db):
    p = make_place(db)
    body = client.get(f"/api/v1/places/{p.id}/quality").json()
    assert body["pqi"] is None and body["note"] == "not_assessed"


def test_unpublished_place_hidden(client, db):
    p = make_place(db, published=False)
    assert client.get(f"/api/v1/places/{p.id}").status_code == 404


def test_insufficient_evidence_stores_null_score(db):
    p = make_place(db)
    _, r = run_assessment(db, p.id, AssessmentTrigger.initial)
    cur = db.scalar(select(PQIScore).where(PQIScore.place_id == p.id, PQIScore.is_current))
    assert r.score is None and cur.score is None and cur.tier is PQITier.insufficient_evidence


def test_assessment_single_current_and_history(client, db):
    p = make_place(db)
    add_evidence(db, p)
    _, h = make_user(db, UserRole.assessor, "a@example.com")
    for _ in range(2):
        res = client.post(f"/api/v1/admin/places/{p.id}/assessments", headers=h)
        assert res.status_code == 200, res.text
    assert res.json()["score"] is not None
    assert len(db.scalars(select(PQIScore).where(PQIScore.place_id == p.id, PQIScore.is_current)).all()) == 1
    assert len(db.scalars(select(PQIScoreHistory).where(PQIScoreHistory.place_id == p.id)).all()) == 2
    d = client.get(f"/api/v1/places/{p.id}").json()
    assert d["pqi_score"] == res.json()["score"] and d["identity_verified"] is True and d["lat"] == 56.0465
    assert client.get(f"/api/v1/places/{p.id}/passport").json()


def test_admin_requires_staff_role(client, db):
    p = make_place(db)
    assert client.post(f"/api/v1/admin/places/{p.id}/assessments").status_code == 401
    _, h = make_user(db)
    assert client.post(f"/api/v1/admin/places/{p.id}/assessments", headers=h).status_code == 403


def test_geo_search_and_compare(client, db):
    a, b = make_place(db, "Alpha Bil"), make_place(db, "Beta Bil")
    near = client.get("/api/v1/places", params={"lat": 56.046, "lng": 12.695, "radius_m": 1000}).json()
    assert {x["name"] for x in near} >= {"Alpha Bil", "Beta Bil"} and near[0]["distance_m"] < 1000
    assert client.get("/api/v1/places", params={"lat": 59.33, "lng": 18.06, "radius_m": 1000}).json() == []
    cmp = client.get("/api/v1/places/compare", params={"ids": f"{a.id},{b.id}"}).json()
    assert [x["name"] for x in cmp] == ["Alpha Bil", "Beta Bil"]


def test_register_login_me(client, db):
    r = client.post("/api/v1/auth/register", json={"email": "New@Example.com", "password": "long-password-1",
                                                   "display_name": "New"})
    assert r.status_code == 201 and r.json()["user"]["role"] == "user"
    assert client.post("/api/v1/auth/register", json={"email": "new@example.com", "password": "long-password-1",
                                                      "display_name": "x"}).status_code == 409
    tok = client.post("/api/v1/auth/login", json={"email": "new@example.com", "password": "long-password-1"})
    assert tok.status_code == 200
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok.json()['access_token']}"})
    assert me.json()["email"] == "new@example.com"
    assert client.post("/api/v1/auth/login", json={"email": "new@example.com", "password": "wrong"}).status_code == 401


def test_review_moderation_flow(client, db):
    p = make_place(db)
    _, uh = make_user(db, email="rev@example.com")
    body = {"rating": 4, "body": "Fast service, clear price before the job, car was ready on time.",
            "dimension_ratings": {"service_quality": 4, "consistency": 1}}
    r = client.post(f"/api/v1/places/{p.id}/reviews", json=body, headers=uh)
    assert r.status_code == 201, r.text
    assert client.post(f"/api/v1/places/{p.id}/reviews", json=body, headers=uh).status_code == 409
    assert client.get(f"/api/v1/places/{p.id}/reviews").json() == []  # pending is not public
    _, sh = make_user(db, UserRole.assessor, "staff@example.com")
    queue = client.get("/api/v1/admin/reviews", headers=sh).json()
    assert queue[0]["dimension_ratings"] == {"service_quality": 4}  # consistency can't be self-rated
    client.post(f"/api/v1/admin/reviews/{queue[0]['id']}/moderate", json={"status": "published"}, headers=sh)
    assert len(client.get(f"/api/v1/places/{p.id}/reviews").json()) == 1


def test_owner_review_is_flagged(client, db):
    p = make_place(db)
    u, uh = make_user(db, email="owner@example.com")
    client.post(f"/api/v1/places/{p.id}/claim", json={"role_title": "Owner"}, headers=uh)
    r = client.post(f"/api/v1/places/{p.id}/reviews", headers=uh,
                    json={"rating": 5, "body": "Best workshop in town, everyone should come here always."})
    assert db.get(Review, r.json()["id"]).status is ReviewStatus.flagged


def test_verification_and_claim_flow(client, db):
    p = make_place(db)
    _, sh = make_user(db, UserRole.admin, "admin@example.com")
    v = client.post(f"/api/v1/admin/places/{p.id}/verifications", headers=sh, json={
        "verification_type": "business_identity", "subject": "Org.nr 556000-0000", "method": "Bolagsverket"}).json()
    assert client.post(f"/api/v1/admin/verifications/{v['id']}/decide", headers=sh,
                       json={"status": "rejected"}).status_code == 422  # reason required
    client.post(f"/api/v1/admin/verifications/{v['id']}/decide", headers=sh, json={"status": "verified"})
    assert client.get(f"/api/v1/places/{p.id}").json()["info_status"] == "independently_verified"
    u, uh = make_user(db, email="biz@example.com")
    c = client.post(f"/api/v1/places/{p.id}/claim", json={"role_title": "Owner"}, headers=uh).json()
    assert client.post(f"/api/v1/places/{p.id}/appeals", headers=uh,
                       json={"message": "We have new certificates to show you."}).status_code == 403
    client.post(f"/api/v1/admin/claims/{c['id']}/decide", headers=sh, json={"status": "verified"})
    assert u.role is UserRole.business_owner
    assert client.post(f"/api/v1/places/{p.id}/appeals", headers=uh,
                       json={"message": "We have new certificates to show you."}).status_code == 201
    stats = client.get("/api/v1/admin/stats", headers=sh).json()
    assert stats["open_appeals"] >= 1
    assert any(e["action"] == "claim.verified" for e in client.get("/api/v1/admin/audit-log", headers=sh).json())


def test_admin_create_and_publish_place(client, db):
    from tests.conftest import make_category
    make_category(db, "automotive-t")
    _, sh = make_user(db, UserRole.admin, "admin2@example.com")
    r = client.post("/api/v1/admin/places", headers=sh, json={
        "name": "Öresund Bilservice", "category_slug": "automotive-t", "street_address": "Testgatan 1",
        "lat": 56.05, "lng": 12.70, "source_name": "hitta.se", "source_url": "https://www.hitta.se/",
        "info_status": "public_source"})
    assert r.status_code == 201, r.text
    pid = r.json()["id"]
    assert r.json()["slug"].startswith("oresund-bilservice") and r.json()["source"]["name"] == "hitta.se"
    assert client.get(f"/api/v1/places/{pid}").status_code == 404
    client.patch(f"/api/v1/admin/places/{pid}", headers=sh, json={"is_published": True})
    assert client.get(f"/api/v1/places/{pid}").status_code == 200


def test_advisor_unavailable_without_key(client, db):
    r = client.post("/api/v1/advisor/ask", json={"question": "Bästa verkstad för BMW?", "locale": "sv"})
    assert r.status_code == 503


def test_methodology_is_public(client):
    assert client.get("/api/v1/methodology").json()["weights"]["customer_satisfaction"] == 0.30
