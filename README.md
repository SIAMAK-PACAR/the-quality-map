# The Quality Map

*Find the best. Know why. Trust your choice.* — the brief is in [MASTER_PROMPT.md](MASTER_PROMPT.md), the API in [API_CONTRACT.md](API_CONTRACT.md).

- `backend/` — FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL/PostGIS. PQI and Evidence Confidence engines, verification workflows, reviews with authenticity checks, business claims & appeals, JWT + roles, admin API, audit log, AI Quality Advisor (strict tool-calling, disabled until an AI key is set).
- `frontend/` — Next.js 15 (App Router) + TypeScript + Tailwind + MapLibre.

Hosted on Railway (Postgres + `api` service from `backend/` + `web` service from `frontend/`).

## Backend env
| Variable | Purpose |
|---|---|
| `QM_DATABASE_URL` | Postgres URL |
| `QM_ENV` | `production` enforces a real JWT secret |
| `QM_JWT_SECRET` | token signing secret |
| `QM_CORS_ORIGINS` | the web URL |
| `QM_BOOTSTRAP_ADMIN_EMAIL` | the first account registered with this email becomes admin |
| `QM_ANTHROPIC_API_KEY` | optional: enables the AI advisor |

Tests: `cd backend && pytest` (needs a migrated Postgres with PostGIS).
