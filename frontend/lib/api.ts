import { API_BASE } from "./config";
import type {
  AdminAppeal,
  AdminClaim,
  AdminPlaceSummary,
  AdminReview,
  AdminStats,
  AdminVerification,
  AdvisorAnswer,
  AppealResult,
  AssessmentResult,
  AuditEntry,
  AuthResponse,
  BestList,
  CandidateIn,
  CandidateOut,
  CandidateStatus,
  Category,
  Checklist,
  ClaimResult,
  FeedbackLink,
  FeedbackTarget,
  Inspection,
  InspectionIn,
  InspectionResult,
  ListSummary,
  Methodology,
  PassportItem,
  PlaceDetail,
  PlaceInput,
  PlacePatch,
  PlaceSearchParams,
  PlaceSummary,
  PublicVerification,
  Quality,
  Review,
  ReviewIn,
  ReviewStatus,
  ScoreHistoryEntry,
  User,
  VerificationStatus,
  VerificationType,
} from "./types";

const TOKEN_KEY = "qm.token";

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  constructor(status: number, detail: string) {
    super(detail || `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
  /** Network failure / API unreachable. */
  get isNetwork(): boolean {
    return this.status === 0;
  }
}

export const tokenStore = {
  get(): string | null {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string): void {
    try {
      window.localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* storage unavailable (private mode) — session stays in memory only */
    }
  },
  clear(): void {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

function detailFrom(body: unknown): string {
  if (body && typeof body === "object" && "detail" in body) {
    const d = (body as { detail: unknown }).detail;
    if (typeof d === "string") return d;
    if (Array.isArray(d)) {
      return d
        .map((e) => {
          if (e && typeof e === "object" && "msg" in e) {
            const loc = "loc" in e && Array.isArray(e.loc) ? e.loc.filter((x: unknown) => x !== "body").join(".") : "";
            return loc ? `${loc}: ${String(e.msg)}` : String(e.msg);
          }
          return String(e);
        })
        .join("; ");
    }
  }
  return "";
}

type Query = Record<string, string | number | boolean | null | undefined>;

function buildUrl(path: string, query?: Query): string {
  const url = `${API_BASE}${path}`;
  if (!query) return url;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const qs = sp.toString();
  return qs ? `${url}?${qs}` : url;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  query?: Query;
  body?: unknown;
  auth?: boolean;
  signal?: AbortSignal;
  /** For server components: Next.js fetch cache options. */
  next?: { revalidate?: number | false };
  cache?: RequestCache;
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.auth !== false) {
    const token = tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? "GET",
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: opts.signal,
      cache: opts.cache,
      ...(opts.next ? { next: opts.next } : {}),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "network");
  }
  if (res.status === 204) return undefined as T;
  let body: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  if (!res.ok) throw new ApiError(res.status, detailFrom(body) || (typeof body === "string" ? body : ""));
  return body as T;
}

/* ---------------- Public ---------------- */

export const api = {
  categories: (signal?: AbortSignal) => request<Category[]>("/categories", { signal, auth: false }),

  searchPlaces: (params: PlaceSearchParams, signal?: AbortSignal) =>
    request<PlaceSummary[]>("/places", { query: { ...params }, signal, auth: false }),

  comparePlaces: (ids: string[], signal?: AbortSignal) =>
    request<PlaceDetail[]>("/places/compare", { query: { ids: ids.join(",") }, signal, auth: false }),

  place: (id: string, init?: Pick<RequestOptions, "cache" | "next" | "signal">) =>
    request<PlaceDetail>(`/places/${encodeURIComponent(id)}`, { ...init, auth: false }),

  quality: (id: string, init?: Pick<RequestOptions, "cache" | "next" | "signal">) =>
    request<Quality>(`/places/${encodeURIComponent(id)}/quality`, { ...init, auth: false }),

  qualityHistory: (id: string, init?: Pick<RequestOptions, "cache" | "next" | "signal">) =>
    request<ScoreHistoryEntry[]>(`/places/${encodeURIComponent(id)}/quality/history`, { ...init, auth: false }),

  passport: (id: string, init?: Pick<RequestOptions, "cache" | "next" | "signal">) =>
    request<PassportItem[]>(`/places/${encodeURIComponent(id)}/passport`, { ...init, auth: false }),

  verifications: (id: string, init?: Pick<RequestOptions, "cache" | "next" | "signal">) =>
    request<PublicVerification[]>(`/places/${encodeURIComponent(id)}/verifications`, { ...init, auth: false }),

  reviews: (id: string, init?: Pick<RequestOptions, "cache" | "next" | "signal">) =>
    request<Review[]>(`/places/${encodeURIComponent(id)}/reviews`, { ...init, auth: false }),

  methodology: (category?: string, init?: Pick<RequestOptions, "cache" | "next" | "signal">) =>
    request<Methodology>("/methodology", { query: { category }, ...init, auth: false }),

  askAdvisor: (body: { question: string; locale: string; lat?: number; lng?: number }, signal?: AbortSignal) =>
    request<AdvisorAnswer>("/advisor/ask", { method: "POST", body, signal }),

  /* ---------------- Bästa i Helsingborg ---------------- */

  lists: (init?: Pick<RequestOptions, "cache" | "next" | "signal">) =>
    request<ListSummary[]>("/lists", { ...init, auth: false }),

  /** Selected entries only; candidates are never public. `locale` controls the language of `highlights`. */
  list: (key: string, locale?: string, init?: Pick<RequestOptions, "cache" | "next" | "signal">) =>
    request<BestList>(`/lists/${encodeURIComponent(key)}`, { query: { locale }, ...init, auth: false }),

  feedbackTarget: (token: string, signal?: AbortSignal) =>
    request<FeedbackTarget>(`/feedback/${encodeURIComponent(token)}`, { signal, auth: false }),

  /** Requires login. Stored as a visit-confirmed experience; still moderated before publishing. */
  submitFeedback: (token: string, body: ReviewIn) =>
    request<Review>(`/feedback/${encodeURIComponent(token)}`, { method: "POST", body }),

  /** Staff only (assessor/admin). */
  checklist: (listKey: string, signal?: AbortSignal) =>
    request<Checklist>(`/checklists/${encodeURIComponent(listKey)}`, { signal }),

  /* ---------------- Auth & users ---------------- */

  register: (body: { email: string; password: string; display_name: string }) =>
    request<AuthResponse>("/auth/register", { method: "POST", body, auth: false }),

  login: (body: { email: string; password: string }) =>
    request<AuthResponse>("/auth/login", { method: "POST", body, auth: false }),

  me: (signal?: AbortSignal) => request<User>("/auth/me", { signal }),

  submitReview: (placeId: string, body: ReviewIn) => request<Review>(`/places/${encodeURIComponent(placeId)}/reviews`, { method: "POST", body }),

  claimPlace: (placeId: string, body: { role_title: string }) =>
    request<ClaimResult>(`/places/${encodeURIComponent(placeId)}/claim`, { method: "POST", body }),

  submitAppeal: (placeId: string, body: { message: string; evidence_url?: string }) =>
    request<AppealResult>(`/places/${encodeURIComponent(placeId)}/appeals`, { method: "POST", body }),

  respondToReview: (reviewId: string, body: { body: string }) =>
    request<Review>(`/reviews/${encodeURIComponent(reviewId)}/response`, { method: "POST", body }),

  /* ---------------- Admin ---------------- */

  admin: {
    stats: (signal?: AbortSignal) => request<AdminStats>("/admin/stats", { signal }),
    places: (params: { q?: string; limit?: number; offset?: number }, signal?: AbortSignal) =>
      request<AdminPlaceSummary[]>("/admin/places", { query: { ...params }, signal }),
    createPlace: (body: PlaceInput) => request<PlaceDetail>("/admin/places", { method: "POST", body }),
    updatePlace: (id: string, body: PlacePatch) =>
      request<PlaceDetail>(`/admin/places/${encodeURIComponent(id)}`, { method: "PATCH", body }),
    verifications: (status: VerificationStatus | undefined, signal?: AbortSignal) =>
      request<AdminVerification[]>("/admin/verifications", { query: { status }, signal }),
    createVerification: (
      placeId: string,
      body: { verification_type: VerificationType; subject: string; method: string; evidence?: Record<string, unknown> },
    ) =>
      request<AdminVerification>(`/admin/places/${encodeURIComponent(placeId)}/verifications`, {
        method: "POST",
        body,
      }),
    decideVerification: (id: string, body: { status: "verified" | "rejected"; rejection_reason?: string }) =>
      request<AdminVerification>(`/admin/verifications/${encodeURIComponent(id)}/decide`, { method: "POST", body }),
    reviews: (status: ReviewStatus | undefined, signal?: AbortSignal) =>
      request<AdminReview[]>("/admin/reviews", { query: { status }, signal }),
    moderateReview: (id: string, status: Exclude<ReviewStatus, "pending">) =>
      request<Review>(`/admin/reviews/${encodeURIComponent(id)}/moderate`, { method: "POST", body: { status } }),
    claims: (status: string | undefined, signal?: AbortSignal) =>
      request<AdminClaim[]>("/admin/claims", { query: { status }, signal }),
    decideClaim: (id: string, status: "verified" | "rejected") =>
      request<AdminClaim>(`/admin/claims/${encodeURIComponent(id)}/decide`, { method: "POST", body: { status } }),
    appeals: (signal?: AbortSignal) => request<AdminAppeal[]>("/admin/appeals", { signal }),
    resolveAppeal: (id: string, resolution: string) =>
      request<AdminAppeal>(`/admin/appeals/${encodeURIComponent(id)}/resolve`, {
        method: "POST",
        body: { resolution },
      }),
    runAssessment: (placeId: string) =>
      request<AssessmentResult>(`/admin/places/${encodeURIComponent(placeId)}/assessments`, { method: "POST" }),
    candidates: (listKey: string, signal?: AbortSignal) =>
      request<CandidateOut[]>(`/admin/lists/${encodeURIComponent(listKey)}/candidates`, { signal }),
    addCandidate: (listKey: string, body: CandidateIn) =>
      request<CandidateOut>(`/admin/lists/${encodeURIComponent(listKey)}/candidates`, { method: "POST", body }),
    setCandidateStatus: (entryId: string, status: CandidateStatus) =>
      request<CandidateOut>(`/admin/candidates/${encodeURIComponent(entryId)}`, { method: "PATCH", body: { status } }),
    createInspection: (placeId: string, body: InspectionIn) =>
      request<InspectionResult>(`/admin/places/${encodeURIComponent(placeId)}/inspections`, { method: "POST", body }),
    inspections: (placeId: string, signal?: AbortSignal) =>
      request<Inspection[]>(`/admin/places/${encodeURIComponent(placeId)}/inspections`, { signal }),
    feedbackLink: (placeId: string) =>
      request<FeedbackLink>(`/admin/places/${encodeURIComponent(placeId)}/feedback-link`),
    auditLog: (limit: number, signal?: AbortSignal) =>
      request<AuditEntry[]>("/admin/audit-log", { query: { limit }, signal }),
  },
};
