# The Quality Map — API contract v1 (base: `${NEXT_PUBLIC_API_URL}/api/v1`)

All JSON. Auth: `Authorization: Bearer <JWT>` from `/auth/login`. Roles: `user`, `business_owner`, `assessor`, `admin`.
Locales: `sv` (default), `en`. i18n fields are objects like `{"sv": "...", "en": "..."}` — fall back sv → en → first value.
Enums:
- tier: `elite | premium | approved | not_eligible | insufficient_evidence`
- confidence: `high | medium | low | insufficient`
- info_status: `independently_verified | officially_documented | business_submitted | customer_reported | public_source | unverified | outdated | unavailable`
- verification_type: `business_identity | ownership | service | qualification | certification | address`
- verification_status: `pending | verified | rejected | expired`
- review_status: `pending | published | flagged | removed`

## Public
| Method | Path | Response |
|---|---|---|
| GET | `/categories` | `Category[]` = `{id, slug, name_i18n, is_active}` |
| GET | `/places?q=&category=&min_tier=&lat=&lng=&radius_m=&limit=&offset=` | `PlaceSummary[]` |
| GET | `/places/compare?ids=uuid,uuid,uuid` (2–4) | `PlaceDetail[]` |
| GET | `/places/{id}` | `PlaceDetail` |
| GET | `/places/{id}/quality` | `Quality` |
| GET | `/places/{id}/quality/history` | `{previous_score, new_score, previous_tier, new_tier, reason, changed_at}[]` |
| GET | `/places/{id}/passport` | `{item_type, title_i18n, detail, source_label, verification_method, status, recorded_at}[]` |
| GET | `/places/{id}/verifications` | `{verification_type, status, subject, method, decided_at}[]` |
| GET | `/places/{id}/reviews` | `Review[]` (published only) |
| GET | `/methodology?category=` | `{version, weights:{dim:float}, min_weight_coverage, min_evidence_items, tiers:{...}}` |
| POST | `/advisor/ask` body `{question, locale, lat?, lng?}` | `{answer, places: PlaceSummary[], grounded: true}`; **503** `{detail}` when AI is not configured — UI must show "AI advisor not available yet" |

```
PlaceSummary = {id, name, slug, category_slug, city, street_address, lat, lng, info_status,
                identity_verified: bool, pqi_score: float|null, pqi_tier, confidence, distance_m: float|null}
PlaceDetail  = PlaceSummary + {description_i18n, phone, website, opening_hours: object|null,
                source: {name, url}|null, collected_at, last_verified_at,
                services: [{id, name_i18n, is_confirmed, info_status, prices:[{amount_min, amount_max, currency, unit, info_status}]}],
                quality: Quality, verifications: [...]}
Quality      = {place_id, pqi: {score|null, tier, dimension_scores:{dim: float|null}, weights_used, methodology_version, calculated_at}|null,
                confidence: {level, value, factors:{name: float}, calculated_at}|null, note: string}
Review       = {id, rating, dimension_ratings, body, experience_date, is_verified_experience, business_response, created_at, author_name}
```
Dimensions: `customer_satisfaction, service_quality, trust_verification, consistency, facilities_experience`.

## Auth & users
| POST | `/auth/register` `{email, password, display_name}` | `{access_token, token_type, user}` |
| POST | `/auth/login` `{email, password}` | `{access_token, token_type, user}` |
| GET | `/auth/me` | `User = {id, email, display_name, role, locale}` |
| POST | `/places/{id}/reviews` (auth) `{rating 1-5, dimension_ratings?, body, experience_date?}` | `Review` (status pending until moderated) |
| POST | `/places/{id}/claim` (auth) `{role_title}` | `{id, authorization_status}` |
| POST | `/places/{id}/appeals` (auth, approved owner) `{message, evidence_url?}` | `{id, status}` |
| POST | `/reviews/{id}/response` (auth, approved owner) `{body}` | `Review` |

## Admin (role assessor or admin)
| GET | `/admin/stats` | `{places, published, assessed, pending_verifications, pending_reviews, pending_claims, open_appeals}` |
| GET | `/admin/places?q=&limit=&offset=` | `PlaceSummary[]` (incl. unpublished, + `is_published`) |
| POST | `/admin/places` `{name, category_slug, city, street_address, postal_code?, lat?, lng?, phone?, website?, org_number?, source_name?, source_url?, info_status}` | `PlaceDetail` |
| PATCH | `/admin/places/{id}` (any of the above + `is_published`) | `PlaceDetail` |
| GET | `/admin/verifications?status=pending` | `{id, place_id, place_name, verification_type, status, subject, method, evidence, created_at}[]` |
| POST | `/admin/places/{id}/verifications` `{verification_type, subject, method, evidence?}` | verification |
| POST | `/admin/verifications/{id}/decide` `{status: verified|rejected, rejection_reason?}` | verification |
| GET | `/admin/reviews?status=pending` | `Review[]` + `place_id, place_name, authenticity_score` |
| POST | `/admin/reviews/{id}/moderate` `{status: published|flagged|removed}` | `Review` |
| GET | `/admin/claims?status=pending` / POST `/admin/claims/{id}/decide` `{status}` | |
| GET | `/admin/appeals` / POST `/admin/appeals/{id}/resolve` `{resolution}` | |
| POST | `/admin/places/{id}/assessments` | `{run_id, score, tier, confidence, recommendable, reasons[]}` |
| GET | `/admin/audit-log?limit=` | `{id, actor_email, action, entity_type, entity_id, payload, created_at}[]` |
