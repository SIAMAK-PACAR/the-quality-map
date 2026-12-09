"""Category checklists for on-site / mystery assessments (principle 17: category-specific methodology).

Each item maps to ONE PQI dimension. Scale items: 1 (poor) … 5 (excellent). Yes/no items: yes = 100, no = 0.
Customer satisfaction is never scored by an assessor — it comes only from verified customers.
"""
from dataclasses import dataclass

from app.models.enums import PQIDimension as D

SQ, FX, TR = D.service_quality, D.facilities_experience, D.trust_verification


@dataclass(frozen=True)
class Item:
    id: str
    sv: str
    en: str
    dimension: D
    kind: str = "scale"  # or "yesno"


@dataclass(frozen=True)
class Section:
    sv: str
    en: str
    items: tuple[Item, ...]


@dataclass(frozen=True)
class Checklist:
    key: str
    version: str
    sv: str
    en: str
    sections: tuple[Section, ...]

    def items(self) -> dict[str, Item]:
        return {i.id: i for s in self.sections for i in s.items}


TRUST_COMMON = Section("Förtroende & transparens", "Trust & transparency", (
    Item("prices_visible", "Priser tydligt synliga innan köp", "Prices clearly shown before purchase", TR, "yesno"),
    Item("receipt", "Kvitto/specifikation ges utan att fråga", "Receipt/itemisation given without asking", TR, "yesno"),
    Item("honest_advice", "Ärliga råd, ingen påtryckning att köpa mer", "Honest advice, no upselling pressure", TR),
    Item("complaint_handling", "Tydlig policy för reklamation/klagomål", "Clear complaints/warranty policy", TR, "yesno"),
))

LISTS: dict[str, dict] = {
    "restaurants": {"category": "restaurants", "subtypes": ["restaurant"],
                    "sv": "Bästa restaurangerna", "en": "Best restaurants",
                    "dsv": "Restauranger där mat, service och helhet håller hög nivå – bedömt på plats.",
                    "den": "Restaurants where food, service and overall experience are consistently excellent – assessed on site."},
    "cafes": {"category": "restaurants", "subtypes": ["cafe"], "sv": "Bästa kaféerna", "en": "Best cafés",
              "dsv": "Kaféer med riktigt bra kaffe, bakverk och miljö.", "den": "Cafés with genuinely good coffee, baking and atmosphere."},
    "workshops": {"category": "automotive", "subtypes": ["car_repair", "tyres"],
                  "sv": "Bästa bilverkstäderna", "en": "Best car workshops",
                  "dsv": "Verkstäder med kompetens, ärlig prissättning och garanti.",
                  "den": "Workshops with proven competence, honest pricing and warranty."},
    "carwash": {"category": "automotive", "subtypes": ["car_wash", "detailing"],
                "sv": "Bästa biltvätt & detailing", "en": "Best car wash & detailing",
                "dsv": "Tvätt och detailing som tar hand om lacken – bedömt av en yrkesperson.",
                "den": "Washing and detailing that truly cares for your paint – assessed by a professional."},
    "hair": {"category": "beauty", "subtypes": ["hairdresser", "barber", "beauty"],
             "sv": "Bästa frisörerna & barberarna", "en": "Best hairdressers & barbers",
             "dsv": "Hantverk, hygien och bemötande i toppklass.", "den": "Top-class craft, hygiene and care."},
    "dentists": {"category": "dental", "subtypes": ["dentist"], "sv": "Bästa tandläkarna", "en": "Best dentists",
                 "dsv": "Kliniker med tydlig information, god tillgänglighet och dokumenterad kompetens.",
                 "den": "Clinics with clear information, good access and documented competence."},
}

CHECKLISTS: dict[str, Checklist] = {
    "restaurants": Checklist("restaurants", "1.0", "Restaurang", "Restaurant", (
        Section("Mat", "Food", (
            Item("food_taste", "Smak och balans", "Taste and balance", SQ),
            Item("food_ingredients", "Råvarornas kvalitet och färskhet", "Quality and freshness of ingredients", SQ),
            Item("food_execution", "Tillagning (temperatur, tekniska fel)", "Execution (temperature, technical faults)", SQ),
            Item("food_value", "Prisvärdhet", "Value for money", SQ),
        )),
        Section("Service", "Service", (
            Item("svc_welcome", "Bemötande och välkomnande", "Welcome and attitude", SQ),
            Item("svc_knowledge", "Kunskap om menyn/allergener", "Knowledge of menu/allergens", SQ),
            Item("svc_timing", "Tempo och väntetider", "Pace and waiting times", SQ),
        )),
        Section("Miljö & hygien", "Environment & hygiene", (
            Item("env_clean", "Renlighet i matsal", "Cleanliness of dining room", FX),
            Item("env_toilet", "Renlighet på toalett", "Toilet cleanliness", FX),
            Item("env_comfort", "Atmosfär, ljud och komfort", "Atmosphere, noise and comfort", FX),
            Item("env_access", "Tillgänglighet (rullstol, barnvagn)", "Accessibility (wheelchair, pram)", FX, "yesno"),
        )),
        TRUST_COMMON,
    )),
    "cafes": Checklist("cafes", "1.0", "Kafé", "Café", (
        Section("Kaffe & bakverk", "Coffee & baking", (
            Item("coffee_quality", "Kaffets kvalitet (extraktion, mjölk)", "Coffee quality (extraction, milk)", SQ),
            Item("baking_fresh", "Bakverk färska och hembakade", "Pastries fresh and house-made", SQ),
            Item("food_value", "Prisvärdhet", "Value for money", SQ),
        )),
        Section("Service", "Service", (
            Item("svc_welcome", "Bemötande", "Welcome and attitude", SQ),
            Item("svc_timing", "Väntetid", "Waiting time", SQ),
        )),
        Section("Miljö & hygien", "Environment & hygiene", (
            Item("env_clean", "Renlighet", "Cleanliness", FX),
            Item("env_toilet", "Toalett", "Toilet", FX),
            Item("env_comfort", "Sittplatser och atmosfär", "Seating and atmosphere", FX),
        )),
        TRUST_COMMON,
    )),
    "workshops": Checklist("workshops", "1.0", "Bilverkstad", "Car workshop", (
        Section("Kompetens & arbete", "Competence & work", (
            Item("diag_clear", "Felsökning förklaras begripligt", "Diagnosis explained clearly", SQ),
            Item("quote_before", "Skriftlig offert/kostnadsförslag före arbete", "Written quote before work", TR, "yesno"),
            Item("work_quality", "Arbetets kvalitet vid kontroll", "Quality of work on inspection", SQ),
            Item("parts_explained", "Originaldelar/likvärdiga delar redovisas", "Parts (OEM/equivalent) disclosed", TR, "yesno"),
            Item("old_parts", "Utbytta delar visas/erbjuds", "Replaced parts shown/offered", TR, "yesno"),
            Item("deadline_kept", "Utlovad tid hölls", "Promised time kept", SQ),
        )),
        Section("Verkstad & bemötande", "Premises & service", (
            Item("shop_order", "Ordning och renlighet i verkstaden", "Order and cleanliness of workshop", FX),
            Item("car_returned_clean", "Bilen lämnas tillbaka ren och skyddad", "Car returned clean and protected", FX),
            Item("reception", "Mottagning och kommunikation", "Reception and communication", SQ),
        )),
        Section("Formalia", "Credentials", (
            Item("warranty", "Garanti på arbete och delar", "Warranty on work and parts", TR, "yesno"),
            Item("certified", "Branschcertifiering (t.ex. MRF/märkesauktorisation)", "Industry certification (e.g. MRF/brand)", TR, "yesno"),
        )),
        TRUST_COMMON,
    )),
    "carwash": Checklist("carwash", "1.0", "Biltvätt & detailing", "Car wash & detailing", (
        Section("Tvättmetod", "Wash method", (
            Item("prewash", "Förtvätt/avfettning före kontakttvätt", "Pre-wash/snow foam before contact wash", SQ, "yesno"),
            Item("two_bucket", "Tvåhinksmetod / rena tvättvantar", "Two-bucket method / clean wash mitts", SQ, "yesno"),
            Item("ph_products", "Lackvänliga produkter (pH-neutralt schampo)", "Paint-safe products (pH-neutral shampoo)", SQ, "yesno"),
            Item("drying", "Torkning (mikrofiber/blåsning, inga repor)", "Drying (microfibre/blower, no marring)", SQ),
            Item("wheels", "Fälgar och däck rengjorda separat", "Wheels and tyres cleaned separately", SQ),
        )),
        Section("Resultat", "Result", (
            Item("paint_result", "Lackens finish efteråt (glans, inga hologram/swirls)", "Paint finish after (gloss, no holograms/swirls)", SQ),
            Item("details", "Detaljer: fogar, emblem, dörrkarmar", "Details: seams, badges, door jambs", SQ),
            Item("interior", "Interiör: dammsugning, rutor, plaster", "Interior: vacuum, glass, plastics", SQ),
        )),
        Section("Anläggning & kunskap", "Facility & expertise", (
            Item("lighting", "Bra inspektionsbelysning", "Proper inspection lighting", FX, "yesno"),
            Item("facility_clean", "Ren och ordnad anläggning", "Clean, organised facility", FX),
            Item("expert_advice", "Kunnig rådgivning om coating/PPF/vård", "Knowledgeable advice on coating/PPF/care", SQ),
            Item("certified_installer", "Certifierad installatör (coating/PPF-märke)", "Certified installer (coating/PPF brand)", TR, "yesno"),
            Item("water_recycling", "Godkänd vattenhantering (oljeavskiljare)", "Approved water handling (oil separator)", TR, "yesno"),
        )),
        TRUST_COMMON,
    )),
    "hair": Checklist("hair", "1.0", "Frisör & barberare", "Hairdresser & barber", (
        Section("Hantverk", "Craft", (
            Item("consultation", "Konsultation före klippning", "Consultation before the cut", SQ),
            Item("result", "Resultat enligt önskemål", "Result matches the request", SQ),
            Item("technique", "Teknik och precision", "Technique and precision", SQ),
            Item("aftercare_advice", "Råd om skötsel/produkter utan påtryckning", "Aftercare advice without pressure", SQ),
        )),
        Section("Hygien & miljö", "Hygiene & environment", (
            Item("tools_clean", "Verktyg rengörs/desinficeras mellan kunder", "Tools cleaned/disinfected between clients", FX, "yesno"),
            Item("fresh_towels", "Rena handdukar/kappor per kund", "Fresh towels/capes per client", FX, "yesno"),
            Item("salon_clean", "Salongens renlighet", "Salon cleanliness", FX),
        )),
        Section("Bokning & tid", "Booking & time", (
            Item("on_time", "Började i tid", "Started on time", SQ),
            Item("online_booking", "Onlinebokning med pris", "Online booking with prices", TR, "yesno"),
        )),
        TRUST_COMMON,
    )),
    "dentists": Checklist("dentists", "1.0", "Tandläkare", "Dentist", (
        Section("Information & tillgänglighet", "Information & access", (
            Item("price_list", "Prislista enligt referenspris tydligt tillgänglig", "Price list (reference prices) clearly available", TR, "yesno"),
            Item("treatment_plan", "Skriftlig behandlingsplan och kostnad före behandling", "Written treatment plan and cost before treatment", TR, "yesno"),
            Item("phone_access", "Nåbarhet på telefon/online", "Reachability by phone/online", SQ),
            Item("emergency", "Akuttider erbjuds", "Emergency appointments offered", SQ, "yesno"),
            Item("access", "Tillgänglig entré (hiss/ramp)", "Accessible entrance (lift/ramp)", FX, "yesno"),
        )),
        Section("Bemötande", "Care", (
            Item("explains", "Förklarar fynd och alternativ begripligt", "Explains findings and options clearly", SQ),
            Item("anxiety", "Hänsyn till tandvårdsrädsla", "Considerate of dental anxiety", SQ),
            Item("waiting", "Väntetid i väntrum", "Time in waiting room", SQ),
        )),
        Section("Formalia & miljö", "Credentials & environment", (
            Item("ivo_registered", "Registrerad i IVO:s vårdgivarregister", "Registered in IVO care-provider register", TR, "yesno"),
            Item("fk_affiliated", "Ansluten till Försäkringskassan", "Affiliated with Försäkringskassan", TR, "yesno"),
            Item("clinic_clean", "Klinikens renlighet", "Clinic cleanliness", FX),
        )),
    )),
}

LIST_FOR_SUBTYPE: dict[str, str] = {st: k for k, v in LISTS.items() for st in v["subtypes"]}


def checklist_json(key: str) -> dict:
    c = CHECKLISTS[key]
    return {"key": c.key, "version": c.version, "title_i18n": {"sv": c.sv, "en": c.en},
            "sections": [{"title_i18n": {"sv": s.sv, "en": s.en},
                          "items": [{"id": i.id, "text_i18n": {"sv": i.sv, "en": i.en}, "dimension": i.dimension.value,
                                     "kind": i.kind} for i in s.items]} for s in c.sections]}


def answer_value(item: Item, raw) -> float | None:
    """Normalize an answer to 0..100, or None when not observed / invalid."""
    if raw is None:
        return None
    if item.kind == "yesno":
        return 100.0 if raw is True else 0.0 if raw is False else None
    try:
        v = float(raw)
    except (TypeError, ValueError):
        return None
    return (v - 1) / 4 * 100 if 1 <= v <= 5 else None
