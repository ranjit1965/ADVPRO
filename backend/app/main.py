import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from . import auto_inactive, cert_followup, seed
from .config import settings
from .routers import access, attendance, batch_alerts, celebrations, auth, batch_import, batch_requests, biometric, course_import, course_requests, entries, external, halfyearly, incentives, hr, lookups, master, masters, misc, reports, users

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    seed.run()
    auto_inactive.start_scheduler()
    cert_followup.start_scheduler()
    yield


app = FastAPI(title="Daily Entry Report API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (access, attendance, batch_alerts, celebrations, external, incentives, auth, users, lookups, master, masters, entries, reports, halfyearly, hr, misc, biometric, course_requests, batch_requests, batch_import, course_import):
    app.include_router(r.router, prefix="/api")


@app.middleware("http")
async def daily_jobs(request: Request, call_next):
    """v60: the missing-entry check starts with the first request after its time (works on Vercel too)."""
    auto_inactive.kick()
    return await call_next(request)


@app.get("/api/health")
def health():
    return {"ok": True}
