import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.security import create_token, hash_password
from app.db.session import engine, get_db
from app.main import app
from app.models import Category, Place, User
from app.models.enums import UserRole


def _db_ok() -> bool:
    try:
        with engine.connect() as c:
            c.execute(text("select 1 from place limit 1"))
        return True
    except Exception:
        return False


DB_OK = _db_ok()


@pytest.fixture
def db():
    if not DB_OK:
        pytest.skip("database not available / not migrated")
    conn = engine.connect()
    tx = conn.begin()
    session = Session(bind=conn, join_transaction_mode="create_savepoint", expire_on_commit=False)
    yield session
    session.close()
    tx.rollback()
    conn.close()


@pytest.fixture
def client(db):
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()


def make_user(db, role=UserRole.user, email="u@example.com"):
    u = User(email=email, password_hash=hash_password("correct-horse-1"), display_name="Test", role=role)
    db.add(u)
    db.flush()
    return u, {"Authorization": f"Bearer {create_token(str(u.id), u.role.value)}"}


def make_category(db, slug="test-auto"):
    cat = Category(slug=slug, name_i18n={"en": "Auto"}, is_active=True)
    db.add(cat)
    db.flush()
    return cat


def make_place(db, name="Test Verkstad", published=True):
    cat = make_category(db, slug=f"cat-{name.lower().replace(' ', '-')}")
    p = Place(name=name, slug=name.lower().replace(" ", "-"), category_id=cat.id, city="Helsingborg",
              is_published=published, location="SRID=4326;POINT(12.6945 56.0465)")
    db.add(p)
    db.flush()
    return p
