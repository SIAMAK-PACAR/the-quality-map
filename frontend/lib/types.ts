// Types mirror API_CONTRACT.md (v1). Keep in sync with the backend.

export type Tier = "elite" | "premium" | "approved" | "not_eligible" | "insufficient_evidence";
export type ConfidenceLevel = "high" | "medium" | "low" | "insufficient";
export type InfoStatus =
  | "independently_verified"
  | "officially_documented"
  | "business_submitted"
  | "customer_reported"
  | "public_source"
  | "unverified"
  | "outdated"
  | "unavailable";
export type VerificationType =
  | "business_identity"
  | "ownership"
  | "service"
  | "qualification"
  | "certification"
  | "address";
export type VerificationStatus = "pending" | "verified" | "rejected" | "expired";
export type ReviewStatus = "pending" | "published" | "flagged" | "removed";
export type Role = "user" | "business_owner" | "assessor" | "admin";
export type Dimension =
  | "customer_satisfaction"
  | "service_quality"
  | "trust_verification"
  | "consistency"
  | "facilities_experience";

export const TIERS: readonly Tier[] = ["elite", "premium", "approved", "not_eligible", "insufficient_evidence"];
export const DIMENSIONS: readonly Dimension[] = [
  "customer_satisfaction",
  "service_quality",
  "trust_verification",
  "consistency",
  "facilities_experience",
];
export const INFO_STATUSES: readonly InfoStatus[] = [
  "independently_verified",
  "officially_documented",
  "business_submitted",
  "customer_reported",
  "public_source",
  "unverified",
  "outdated",
  "unavailable",
];
export const VERIFICATION_TYPES: readonly VerificationType[] = [
  "business_identity",
  "ownership",
  "service",
  "qualification",
  "certification",
  "address",
];

/** Localised text, e.g. {"sv": "...", "en": "..."} */
export type I18nText = Record<string, string>;

export interface Category {
  id: string;
  slug: string;
  name_i18n: I18nText;
  is_active: boolean;
}

export interface PlaceSummary {
  id: string;
  name: string;
  slug: string;
  category_slug: string;
  subtype?: string | null;
  city: string;
  street_address: string | null;
  lat: number | null;
  lng: number | null;
  info_status: InfoStatus;
  identity_verified: boolean;
  pqi_score: number | null;
  pqi_tier: Tier;
  confidence: ConfidenceLevel;
  distance_m: number | null;
}

export interface AdminPlaceSummary extends PlaceSummary {
  is_published: boolean;
}

export interface Price {
  amount_min: number | null;
  amount_max: number | null;
  currency: string;
  unit: string | null;
  info_status: InfoStatus;
}

export interface Service {
  id: string;
  name_i18n: I18nText;
  is_confirmed: boolean;
  info_status: InfoStatus;
  prices: Price[];
}

export interface PQI {
  score: number | null;
  tier: Tier;
  dimension_scores: Partial<Record<Dimension, number | null>> & Record<string, number | null>;
  weights_used: Record<string, number>;
  methodology_version: string;
  calculated_at: string;
}

export interface Confidence {
  level: ConfidenceLevel;
  value: number;
  factors: Record<string, number>;
  calculated_at: string;
}

export interface Quality {
  place_id: string;
  pqi: PQI | null;
  confidence: Confidence | null;
  note: string;
}

export interface PublicVerification {
  verification_type: VerificationType;
  status: VerificationStatus;
  subject: string;
  method: string;
  decided_at: string | null;
}

export interface PlaceDetail extends PlaceSummary {
  description_i18n: I18nText | null;
  phone: string | null;
  website: string | null;
  postal_code: string | null;
  org_number: string | null;
  opening_hours: Record<string, unknown> | null;
  source: { name: string; url: string | null } | null;
  collected_at: string | null;
  last_verified_at: string | null;
  services: Service[];
  quality: Quality | null;
  verifications: PublicVerification[];
  is_published?: boolean;
}

export interface ScoreHistoryEntry {
  previous_score: number | null;
  new_score: number | null;
  previous_tier: Tier | null;
  new_tier: Tier;
  reason: string;
  changed_at: string;
}

export interface PassportItem {
  item_type: string;
  title_i18n: I18nText;
  detail: Record<string, unknown> | string | null;
  source_label: string;
  verification_method: string;
  status: InfoStatus;
  recorded_at: string;
}

export interface Review {
  id: string;
  rating: number;
  dimension_ratings: Partial<Record<Dimension, number>> | null;
  body: string;
  experience_date: string | null;
  is_verified_experience: boolean;
  business_response: string | null;
  created_at: string;
  author_name: string | null;
  status?: ReviewStatus;
}

export interface AdminReview extends Review {
  place_id: string;
  place_name: string;
  authenticity_score: number | null;
}

export interface Methodology {
  version: string;
  weights: Record<string, number>;
  min_weight_coverage: number;
  min_evidence_items: number;
  tiers: Record<string, string>;
}

export interface AdvisorAnswer {
  answer: string;
  places: PlaceSummary[];
  grounded: boolean;
}

export interface User {
  id: string;
  email: string;
  display_name: string | null;
  role: Role;
  locale: string | null;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface ClaimResult {
  id: string;
  authorization_status: string;
}

export interface AppealResult {
  id: string;
  status: string;
}

export interface AdminStats {
  places: number;
  published: number;
  assessed: number;
  pending_verifications: number;
  pending_reviews: number;
  pending_claims: number;
  open_appeals: number;
}

export interface AdminVerification {
  id: string;
  place_id: string;
  place_name: string;
  verification_type: VerificationType;
  status: VerificationStatus;
  subject: string;
  method: string;
  evidence: string | Record<string, unknown> | null;
  created_at: string;
}

/** Contract does not specify the claim/appeal list shapes; fields are read defensively. */
export interface AdminClaim {
  id: string;
  place_id?: string;
  place_name?: string;
  user_email?: string;
  user_display_name?: string;
  role_title?: string;
  authorization_status?: string;
  status?: string;
  created_at?: string;
}

export interface AdminAppeal {
  id: string;
  place_id?: string;
  place_name?: string;
  message?: string;
  evidence_url?: string | null;
  status?: string;
  resolution?: string | null;
  created_at?: string;
}

export interface AssessmentResult {
  run_id: string;
  score: number | null;
  tier: Tier;
  confidence: ConfidenceLevel;
  recommendable: boolean;
  reasons: string[];
}

export interface AuditEntry {
  id: string;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  payload: unknown;
  created_at: string;
}

export interface PlaceInput {
  name: string;
  category_slug: string;
  city: string;
  street_address: string;
  postal_code?: string | null;
  lat?: number | null;
  lng?: number | null;
  phone?: string | null;
  website?: string | null;
  org_number?: string | null;
  source_name?: string | null;
  source_url?: string | null;
  info_status: InfoStatus;
}

export type PlacePatch = Partial<PlaceInput> & { is_published?: boolean };

export interface PlaceSearchParams {
  q?: string;
  category?: string;
  min_tier?: Tier;
  lat?: number;
  lng?: number;
  radius_m?: number;
  limit?: number;
  offset?: number;
}

/* ---------------- "Bästa i Helsingborg" (API_BEST_OF.md) ---------------- */

/** Fixed list keys known at launch. The API may add more, so list keys are typed as string elsewhere. */
export const LIST_KEYS = ["restaurants", "cafes", "workshops", "carwash", "hair", "dentists"] as const;
export type KnownListKey = (typeof LIST_KEYS)[number];

export interface ListSummary {
  key: string;
  title_i18n: I18nText;
  description_i18n: I18nText;
  category_slug: string;
  selected_count: number;
  candidate_count: number;
}

/** A selected place on a best-of list: PlaceSummary + ranking evidence. */
export interface BestEntry extends PlaceSummary {
  rank: number;
  assessed_at: string | null;
  dimension_scores: Record<string, number | null>;
  confidence_value: number;
  /** Checklist items scored 5/5 in the latest inspection, in the request locale. */
  highlights: string[];
}

export interface BestList {
  key: string;
  title_i18n: I18nText;
  description_i18n: I18nText;
  category_slug: string;
  candidate_count: number;
  updated_at: string | null;
  selected: BestEntry[];
}

/** Body of POST /places/{id}/reviews and POST /feedback/{token}. */
export interface ReviewIn {
  rating: number;
  dimension_ratings?: Partial<Record<Dimension, number>>;
  body: string;
  experience_date?: string;
}

export interface FeedbackTarget {
  place: PlaceSummary;
}

export type ChecklistItemKind = "scale" | "yesno";

export interface ChecklistItem {
  id: string;
  text_i18n: I18nText;
  dimension: string;
  kind: ChecklistItemKind;
}

export interface ChecklistSection {
  title_i18n: I18nText;
  items: ChecklistItem[];
}

export interface Checklist {
  key: string;
  version: string | number;
  title_i18n: I18nText;
  sections: ChecklistSection[];
}

export type CandidateStatus = "candidate" | "withdrawn";

export interface CandidateSignal {
  label: string;
  url: string;
}

export interface CandidateOut {
  entry_id: string;
  status: CandidateStatus;
  nomination_reason: string;
  signals: CandidateSignal[];
  added_at: string;
  inspections_count: number;
  last_inspection_at: string | null;
  selected: boolean;
  place: PlaceSummary;
}

export interface CandidateIn {
  place_id: string;
  nomination_reason: string;
  signals?: CandidateSignal[];
}

export type VisitType = "mystery" | "announced";
/** scale = 1–5, yesno = boolean, null = not observed (skipped). */
export type InspectionAnswer = number | boolean | null;

export interface InspectionIn {
  list_key: string;
  visited_at: string; // ISO date (YYYY-MM-DD)
  visit_type: VisitType;
  answers: Record<string, InspectionAnswer>;
  notes?: string;
}

export interface InspectionResult {
  inspection_id: string;
  assessment: AssessmentResult;
}

export interface Inspection {
  id: string;
  list_key: string;
  visited_at: string;
  visit_type: VisitType;
  assessor_email: string | null;
  answers: Record<string, InspectionAnswer>;
  notes: string | null;
  created_at: string;
}

export interface FeedbackLink {
  token: string;
  /** "/feedback/<token>" — relative to the frontend origin. */
  path: string;
}
