"""Production entrypoint for Google-only authenticated Saraang API."""
import os
from contextlib import asynccontextmanager

from fastapi import HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

import main

app = main.app


@asynccontextmanager
async def lifespan(app):
    for name in ("DATABASE_URL", "REDIS_URL", "JWT_SECRET_KEY", "GOOGLE_CLIENT_IDS", "CORS_ORIGINS", "ALLOWED_HOSTS"):
        if not os.getenv(name):
            raise RuntimeError(f"Required deployment setting missing: {name}")
    async with main.lifespan(app):
        yield


app.router.lifespan_context = lifespan

# Replace development CORS middleware with explicit allowed origins and methods
app.user_middleware = [m for m in app.user_middleware if m.cls is not CORSMiddleware]
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=[h.strip() for h in os.getenv("ALLOWED_HOSTS", "localhost").split(",") if h.strip()],
)


async def transaction_db(request: Request):
    if main.db_pool is None:
        raise HTTPException(503, "Database pool not initialized")
    async with main.db_pool.acquire() as conn:
        if request.method in {"POST", "PUT", "PATCH", "DELETE"} and request.url.path.startswith("/api/bookings"):
            async with conn.transaction():
                await conn.execute("SELECT pg_advisory_xact_lock(73912002)")
                yield conn
        else:
            yield conn


app.dependency_overrides[main.get_db] = transaction_db


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/ready", tags=["System"])
async def ready():
    state = await main.health_check()
    if state["database"] != "connected" or state["redis"] != "connected":
        raise HTTPException(503, "Dependencies unavailable")
    return {"status": "ready"}
