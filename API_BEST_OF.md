# "Bästa i Helsingborg" — curated best-of lists (API addendum, base `/api/v1`)

Idea: per list, real candidates are nominated from public signals, then assessed with a category checklist
(on-site / mystery visit) + verified customer feedback (in-store QR link). A place appears as **selected** only when
its current PQI is `recommendable` (tier ≥ approved AND confidence ≥ medium). Max 10 per list, ranked by PQI.
Nobody can pay to be listed. Candidates are NEVER shown publicly by name (only a count).

## Lists (fixed keys)
| key | category_slug | subtypes |
|---|---|---|
| restaurants | restaurants | restaurant |
| cafes | restaurants | cafe |
| workshops | automotive | car_repair, tyres |
| carwash | automotive | car_wash, detailing |
| hair | beauty | hairdresser, barber, beauty |
| dentists | dental | dentist |

## Public
- `GET /lists` → `ListSummary[]` = `{key, title_i18n, description_i18n, category_slug, selected_count, candidate_count}`
- `GET /lists/{key}` → `{key, title_i18n, description_i18n, category_slug, candidate_count, updated_at|null,
   selected: BestEntry[]}`
  - `BestEntry = PlaceSummary + {rank:int, assessed_at, dimension_scores:{dim: float|null}, confidence_value: float,
     highlights: string[]}` (highlights = checklist items scored 5/5 in the latest inspection, in the request locale; `?locale=sv|en`)
- `GET /feedback/{token}` → `{place: PlaceSummary}` (404 if unknown)
- `POST /feedback/{token}` (auth) body = ReviewIn → `Review` — stored as a visit-confirmed experience (`is_verified_experience: true`), still moderated.

## Staff (assessor/admin)
- `GET /checklists/{list_key}` → `Checklist = {key, version, title_i18n, sections:[{title_i18n, items:[{id, text_i18n, dimension, kind:"scale"|"yesno"}]}]}`
  - scale = 1–5 (1 poor … 5 excellent), yesno = true/false; any item may be skipped (null) = "not observed".
- `GET /admin/lists/{key}/candidates` → `CandidateOut[]` = `{entry_id, status:"candidate"|"withdrawn", nomination_reason, signals:[{label,url}],
   added_at, inspections_count, last_inspection_at|null, selected:bool, place: PlaceSummary}`
- `POST /admin/lists/{key}/candidates` `{place_id, nomination_reason, signals?}` → `CandidateOut`
- `PATCH /admin/candidates/{entry_id}` `{status}` → `CandidateOut`
- `POST /admin/places/{id}/inspections` `{list_key, visited_at (ISO date), visit_type:"mystery"|"announced", answers:{item_id: number|boolean|null}, notes?}`
   → `{inspection_id, assessment:{run_id, score, tier, confidence, recommendable, reasons[]}}` (an assessment runs automatically)
- `GET /admin/places/{id}/inspections` → `{id, list_key, visited_at, visit_type, assessor_email, answers, notes, created_at}[]`
- `GET /admin/places/{id}/feedback-link` → `{token, path:"/feedback/<token>"}` (created on first call; print as QR in the shop)
