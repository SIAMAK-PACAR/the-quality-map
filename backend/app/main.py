import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.admin import router as admin_router
from app.api.advisor import router as advisor_router
from app.api.community import router as community_router
from app.api.curation import router as curation_router
from app.api.public import router as public_router
from app.core.config import settings

@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.getenv("QM_GEOCODE_ON_START") == "1":
        from app.services.geocode import start_background
        start_background()
    yield


app = FastAPI(title="The Quality Map API", version="1.0.0", lifespan=lifespan,
              description="Find the best. Know why. Trust your choice.")
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
                   allow_credentials=False, allow_methods=["*"], allow_headers=["*"])
for r in (public_router, community_router, admin_router, advisor_router, curation_router):
    app.include_router(r, prefix="/api/v1")


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
