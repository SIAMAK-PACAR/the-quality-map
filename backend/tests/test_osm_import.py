from sqlalchemy import select

from app.models import Place
from app.models.enums import InfoStatus
from app.seed import seed_categories
from app.services.osm_import import build_query, import_osm, parse_element

ELEMENTS = [
    {"type": "node", "id": 1, "lat": 56.05, "lon": 12.70,
     "tags": {"shop": "car_repair", "name": "OSM Verkstad", "addr:street": "Testgatan", "addr:housenumber": "3",
              "website": "example.se"}},
    {"type": "way", "id": 2, "center": {"lat": 56.04, "lon": 12.69}, "tags": {"tourism": "hotel", "name": "OSM Hotell"}},
    {"type": "node", "id": 3, "lat": 56.0, "lon": 12.7, "tags": {"amenity": "cafe"}},                       # no name
    {"type": "node", "id": 4, "lat": 56.0, "lon": 12.7, "tags": {"name": "Gone", "disused:shop": "hairdresser"}},
]


def test_parse():
    r = parse_element(ELEMENTS[0])
    assert r["category"] == "automotive" and r["street"] == "Testgatan 3" and r["website"] == "https://example.se"
    assert parse_element(ELEMENTS[1])["lat"] == 56.04
    assert parse_element(ELEMENTS[2]) is None and parse_element(ELEMENTS[3]) is None
    assert "car_repair" in build_query() and "out center tags" in build_query()


def test_import_is_idempotent_and_scoreless(db):
    seed_categories(db)
    assert import_osm(db, ELEMENTS) == {"added": 2, "updated": 0, "skipped": 2}
    assert import_osm(db, ELEMENTS)["updated"] == 2
    p = db.scalar(select(Place).where(Place.external_ref == "osm:node/1"))
    assert p.info_status is InfoStatus.public_source and p.is_published and p.passport is not None


def test_subtype_and_car_wash():
    from app.services.osm_import import parse_element
    wash = parse_element({"type": "node", "id": 1, "lat": 56.05, "lon": 12.7,
                          "tags": {"amenity": "car_wash", "name": "Tvätt AB"}})
    assert wash["category"] == "automotive" and wash["subtype"] == "car_wash"
    cafe = parse_element({"type": "node", "id": 2, "lat": 56.05, "lon": 12.7,
                          "tags": {"amenity": "cafe", "name": "Fika"}})
    assert cafe["category"] == "restaurants" and cafe["subtype"] == "cafe"


def test_geocode_one_parses_and_handles_empty():
    import httpx

    from app.services.geocode import geocode_one

    def handler(req):
        if "Nowhere" in str(req.url):
            return httpx.Response(200, json=[])
        assert req.headers["user-agent"]
        return httpx.Response(200, json=[{"lat": "56.0465", "lon": "12.6945"}])
    c = httpx.Client(transport=httpx.MockTransport(handler), headers={"User-Agent": "test"})
    assert geocode_one(c, "Bruksgatan 18", None, "Helsingborg") == (56.0465, 12.6945)
    assert geocode_one(c, "Nowhere 1", None, "Helsingborg") is None
