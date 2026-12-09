import {
  Bed, BedDouble, Coffee, createElement, Cross, Droplets, Dumbbell, Hotel, MapPin, Scissors, Sparkles, Utensils,
  Wrench, Disc, SprayCan, Toothbrush, type IconNode,
} from "lucide";

/** What a place IS, shown as its map icon. Keyed by OSM-style subtype, falling back to category. */
export type PlaceKind = {
  key: string;
  icon: IconNode;
  color: string; // pin colour = the kind of business (quality is shown separately by the score badge)
  label: { sv: string; en: string };
};

const K = (key: string, icon: IconNode, color: string, sv: string, en: string): PlaceKind =>
  ({ key, icon, color, label: { sv, en } });

export const KINDS: Record<string, PlaceKind> = {
  restaurant: K("restaurant", Utensils, "#C2410C", "Restaurang", "Restaurant"),
  cafe: K("cafe", Coffee, "#92400E", "Kafé", "Café"),
  car_repair: K("car_repair", Wrench, "#1D4ED8", "Bilverkstad", "Car workshop"),
  tyres: K("tyres", Disc, "#1E3A8A", "Däckverkstad", "Tyre shop"),
  car_wash: K("car_wash", Droplets, "#0891B2", "Biltvätt", "Car wash"),
  detailing: K("detailing", SprayCan, "#0E7490", "Rekond & detailing", "Detailing"),
  hairdresser: K("hairdresser", Scissors, "#BE185D", "Frisör", "Hairdresser"),
  barber: K("barber", Scissors, "#9F1239", "Barberare", "Barber"),
  beauty: K("beauty", Sparkles, "#9D174D", "Skönhet", "Beauty"),
  hotel: K("hotel", Hotel, "#6D28D9", "Hotell", "Hotel"),
  hostel: K("hostel", Bed, "#7C3AED", "Vandrarhem", "Hostel"),
  guest_house: K("guest_house", BedDouble, "#7C3AED", "Pensionat", "Guest house"),
  motel: K("motel", BedDouble, "#7C3AED", "Motell", "Motel"),
  dentist: K("dentist", Toothbrush, "#0F766E", "Tandläkare", "Dentist"),
  // ready for future categories
  gym: K("gym", Dumbbell, "#15803D", "Gym & sport", "Gym & sport"),
  hospital: K("hospital", Cross, "#DC2626", "Vård", "Healthcare"),
  other: K("other", MapPin, "#475569", "Övrigt", "Other"),
};

const CATEGORY_DEFAULT: Record<string, string> = {
  restaurants: "restaurant", automotive: "car_repair", beauty: "hairdresser", hotels: "hotel", dental: "dentist",
};

/**
 * "Bästa i Helsingborg" lists (fixed keys, see API_BEST_OF.md): which kind icon represents each list, and which
 * category/subtypes it covers. Used for list icons and to find the list(s) a place could be selected in without
 * fetching every list.
 */
export const LIST_DEFS: Record<string, { kind: string; category_slug: string; subtypes: readonly string[] }> = {
  restaurants: { kind: "restaurant", category_slug: "restaurants", subtypes: ["restaurant"] },
  cafes: { kind: "cafe", category_slug: "restaurants", subtypes: ["cafe"] },
  workshops: { kind: "car_repair", category_slug: "automotive", subtypes: ["car_repair", "tyres"] },
  carwash: { kind: "car_wash", category_slug: "automotive", subtypes: ["car_wash", "detailing"] },
  hair: { kind: "hairdresser", category_slug: "beauty", subtypes: ["hairdresser", "barber", "beauty"] },
  dentists: { kind: "dentist", category_slug: "dental", subtypes: ["dentist"] },
};

/** Kind icon for a list key; unknown lists fall back to their category's default kind. */
export function listKind(key: string, category_slug?: string): PlaceKind {
  const def = LIST_DEFS[key];
  return KINDS[def?.kind ?? ""] ?? KINDS[CATEGORY_DEFAULT[category_slug ?? ""] ?? ""] ?? KINDS.other!;
}

/** List keys a place may appear in. Narrowed by subtype when known; otherwise every list of its category. */
export function listKeysForPlace(p: { subtype?: string | null; category_slug: string }): string[] {
  const inCat = Object.entries(LIST_DEFS).filter(([, d]) => d.category_slug === p.category_slug);
  const bySub = p.subtype ? inCat.filter(([, d]) => d.subtypes.includes(p.subtype!)) : [];
  return (bySub.length ? bySub : inCat).map(([k]) => k);
}

export function kindOf(p: { subtype?: string | null; category_slug: string }): PlaceKind {
  return KINDS[p.subtype ?? ""] ?? KINDS[CATEGORY_DEFAULT[p.category_slug] ?? ""] ?? KINDS.other!;
}

export function iconSvg(kind: PlaceKind, size = 16): SVGElement {
  return createElement(kind.icon, { width: size, height: size, "stroke-width": 2.25, color: "#fff", "aria-hidden": "true" });
}
