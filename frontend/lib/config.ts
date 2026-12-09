/** Backend base URL (without /api/v1). Inlined at build time from NEXT_PUBLIC_API_URL. */
export const API_ORIGIN: string = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/+$/, "");
export const API_BASE = `${API_ORIGIN}/api/v1`;

/** Launch city: Helsingborg. */
export const DEFAULT_CENTER = { lat: 56.0465, lng: 12.6945 } as const;
export const DEFAULT_ZOOM = 12.5;
export const NEAR_ME_RADIUS_M = 5000;
export const COMPARE_MAX = 4;
export const COMPARE_MIN = 2;
