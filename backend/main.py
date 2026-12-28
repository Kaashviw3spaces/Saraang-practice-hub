"""
Saraang App - FastAPI Backend Application

Main API entrypoint handling:
- Room reservation workflows
- Daily user limit enforcement (Rule 1)
- Participant capacity enforcement (Rule 2)
- AI Acoustic compatibility validation (Rule 3)
- Concurrency and time-range overlap protection
- Redis 'Now Playing' live cache integration
- Celery notification worker triggers
"""

import os
import hmac
import asyncio
from contextlib import asynccontextmanager
from datetime import date, time, datetime
from zoneinfo import ZoneInfo

CAMPUS_TZ = os.getenv("CAMPUS_TIMEZONE", "Asia/Kolkata")


def campus_now() -> datetime:
    return datetime.now(ZoneInfo(CAMPUS_TZ))


def campus_today() -> date:
    return campus_now().date()
from typing import List, Optional, Dict, Any
import logging

from fastapi import FastAPI, HTTPException, status, Query, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import asyncpg

from ai_engine import (
    evaluate_acoustic_compatibility,
    InstrumentAcousticProfile,
    RoomAcousticProfile,
    SessionTypeRules,
    AcousticEvaluation,
)
from redis_client import get_redis_client, close_redis_client, NowPlayingCache
import notifier

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("saraang_api")

# Database Configuration
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    f"postgresql://{os.getenv('POSTGRES_USER', 'postgres')}:{os.getenv('POSTGRES_PASSWORD', 'postgres')}@"
    f"{os.getenv('POSTGRES_HOST', 'localhost')}:{os.getenv('POSTGRES_PORT', '5432')}/"
    f"{os.getenv('POSTGRES_DB', 'saraang_db')}",
)

db_pool: Optional[asyncpg.Pool] = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initializes and tears down async resources (DB pool, Redis)."""
    global db_pool
    logger.info("Initializing asyncpg database pool for %s", DATABASE_URL.split("@")[-1])
    try:
        db_pool = await asyncpg.create_pool(
            dsn=DATABASE_URL,
            min_size=2,
            max_size=10,
            command_timeout=10,
        )
        logger.info("Database pool established.")

        # Ensure notifications table and indexes exist, and users table has profile columns
        async with db_pool.acquire() as conn:
            await conn.execute("""
                CREATE TABLE IF NOT EXISTS notifications (
                    id SERIAL PRIMARY KEY,
                    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    booking_id INT REFERENCES bookings(id) ON DELETE SET NULL,
                    title VARCHAR(150) NOT NULL,
                    message TEXT NOT NULL,
                    type VARCHAR(30) NOT NULL DEFAULT 'info',
                    channel VARCHAR(30) NOT NULL DEFAULT 'IN_APP',
                    action_type VARCHAR(50) DEFAULT 'rebook_or_vacate',
                    is_read BOOLEAN NOT NULL DEFAULT FALSE,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                );
                CREATE INDEX IF NOT EXISTS idx_notifications_user_unread 
                ON notifications(user_id, is_read, created_at DESC);

                ALTER TABLE users ADD COLUMN IF NOT EXISTS primary_instrument VARCHAR(100);
                ALTER TABLE users ADD COLUMN IF NOT EXISTS fun_tags TEXT[];
                ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50) NOT NULL DEFAULT 'member';
                ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
                ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub VARCHAR(128);
                ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
                ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
                ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
                ALTER TABLE users ADD COLUMN IF NOT EXISTS google_calendar_refresh_token_enc TEXT;
                ALTER TABLE users ADD COLUMN IF NOT EXISTS google_calendar_connected_at TIMESTAMPTZ;
                ALTER TABLE users ADD COLUMN IF NOT EXISTS google_calendar_email VARCHAR(150);
                ALTER TABLE bookings ADD COLUMN IF NOT EXISTS google_calendar_event_id VARCHAR(255);

                CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub
                ON users(google_sub) WHERE google_sub IS NOT NULL;
                CREATE INDEX IF NOT EXISTS idx_users_email_lower
                ON users(lower(email));

                CREATE TABLE IF NOT EXISTS room_blackouts (
                    id SERIAL PRIMARY KEY,
                    room_id INT REFERENCES rooms(id) ON DELETE CASCADE,
                    blackout_date DATE NOT NULL,
                    start_time TIME NOT NULL,
                    end_time TIME NOT NULL,
                    reason VARCHAR(200) NOT NULL,
                    created_by INT REFERENCES users(id) ON DELETE SET NULL,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                    CONSTRAINT check_blackout_times CHECK (end_time > start_time)
                );
                CREATE INDEX IF NOT EXISTS idx_room_blackouts_date
                ON room_blackouts(blackout_date, start_time, end_time);

                CREATE TABLE IF NOT EXISTS audit_logs (
                    id SERIAL PRIMARY KEY,
                    actor_id INT REFERENCES users(id) ON DELETE SET NULL,
                    actor_email VARCHAR(150),
                    action VARCHAR(64) NOT NULL,
                    target_type VARCHAR(40),
                    target_id INT,
                    details JSONB NOT NULL DEFAULT '{}'::jsonb,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
                );
                CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
                ON audit_logs(created_at DESC);
            """)
            logger.info("Notifications, Google auth, blackouts, and audit schema verified.")
    except Exception as e:
        logger.error("Failed to connect to PostgreSQL: %s", e)
        raise e

    # Warm up Redis client
    await get_redis_client()

    yield

    # Teardown
    if db_pool:
        await db_pool.close()
        logger.info("Database pool closed.")
    await close_redis_client()
    logger.info("Redis client closed.")


app = FastAPI(
    title="Saraang Music Club Booking & AI Acoustic API",
    description="High-concurrency room booking backend with AI acoustic compatibility enforcement.",
    version="1.0.0",
    lifespan=lifespan,
)

_default_cors = "http://localhost:8081,http://127.0.0.1:8081,http://localhost:19006"
_cors_origins = [o.strip() for o in os.getenv("CORS_ORIGINS", _default_cors).split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    if request.url.path.startswith("/api/admin") or request.url.path.startswith("/api/auth"):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    return response


# Dependency to get a database connection from the pool
async def get_db():
    if db_pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database pool not initialized",
        )
    async with db_pool.acquire() as conn:
        yield conn


# ---------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------

class PushTokenRequest(BaseModel):
    user_id: Optional[int] = None  # Ignored; derived from authenticated Bearer token
    push_token: str = Field(..., min_length=1, max_length=255)
    platform: Optional[str] = "expo"


class UserCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., pattern=r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
    phone_number: Optional[str] = Field(None, max_length=20)
    primary_instrument: Optional[str] = None
    fun_tags: Optional[List[str]] = Field(default_factory=list)


class AuthLoginRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., pattern=r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
    primary_instrument: str = Field(..., min_length=1, max_length=100)
    fun_tags: List[str] = Field(default_factory=list)
    provider: Optional[str] = "email"


class GoogleAuthRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., pattern=r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
    primary_instrument: Optional[str] = "Electric Guitar"
    fun_tags: List[str] = Field(default_factory=list)
    google_token: Optional[str] = None


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    phone_number: Optional[str] = None
    primary_instrument: Optional[str] = None
    fun_tags: Optional[List[str]] = Field(default_factory=list)
    created_at: datetime


class RoomOut(BaseModel):
    id: int
    name: str
    base_capacity: int
    max_decibel_threshold: int
    echo_factor: float


class SessionTypeOut(BaseModel):
    id: int
    name: str
    participant_limit: int
    is_strict_lockdown: bool


class InstrumentOut(BaseModel):
    id: int
    name: str
    category: Optional[str]
    base_decibels: int
    frequency_band: Optional[str]


class BookingInstrumentItem(BaseModel):
    instrument_id: int
    quantity: int = Field(default=1, gt=0)


class BookingCreate(BaseModel):
    user_id: Optional[int] = None  # Ignored; derived from authenticated Bearer token
    room_id: Optional[int] = None
    session_type_id: int
    booking_date: date
    start_time: time
    end_time: time
    practice_mode: Optional[str] = "Solo Practice"
    participant_count: int = Field(default=1, gt=0)
    instruments: List[BookingInstrumentItem] = Field(default_factory=list)


class AcousticCheckRequest(BaseModel):
    room_id: Optional[int] = None
    session_type_id: int
    practice_mode: Optional[str] = "Solo Practice"
    instruments: List[BookingInstrumentItem] = Field(default_factory=list)


class BookingOut(BaseModel):
    id: int
    user_id: int
    user_name: Optional[str] = None
    room_id: int
    assigned_room_id: Optional[int] = None
    room_name: Optional[str] = None
    session_type_id: int
    session_name: Optional[str] = None
    booking_date: date
    start_time: time
    end_time: time
    practice_mode: Optional[str] = "Solo Practice"
    participant_count: int
    status: str
    created_at: datetime
    instruments: List[Dict[str, Any]] = Field(default_factory=list)
    acoustic_warnings: List[str] = Field(default_factory=list)
    google_calendar_event_id: Optional[str] = None


class SlotAvailability(BaseModel):
    start_time: str
    end_time: str
    label: str
    is_available: bool
    status: str
    current_participants: int = 0
    max_participants: int = 8
    instruments_summary: List[str] = Field(default_factory=list)
    collaborative_open: bool = False
    has_solo: bool = False
    booked_session_name: Optional[str] = None
    active_session_name: Optional[str] = None


class SessionSlotsResponse(BaseModel):
    session_type_id: int
    session_name: str
    date: str
    operating_hours: str
    slots: List[SlotAvailability]


# ---------------------------------------------------------
# System & Meta Endpoints
# ---------------------------------------------------------

@app.get("/health", tags=["System"])
async def health_check():
    """Returns database, Redis, and service health status."""
    db_ok = False
    redis_ok = False

    if db_pool:
        try:
            async with db_pool.acquire() as conn:
                val = await conn.fetchval("SELECT 1")
                db_ok = val == 1
        except Exception:
            db_ok = False

    redis = await get_redis_client()
    if redis:
        try:
            redis_ok = await redis.ping()
        except Exception:
            redis_ok = False

    return {
        "status": "healthy" if db_ok else "degraded",
        "database": "connected" if db_ok else "disconnected",
        "redis": "connected" if redis_ok else "disconnected",
        "timestamp": datetime.utcnow().isoformat(),
    }


# ---------------------------------------------------------
# Rishihood University Authentication & Security
# ---------------------------------------------------------
from authenticator import (
    IS_PRODUCTION,
    create_auth_router,
    is_rishihood_email,
)

auth_router = create_auth_router(get_db)
app.include_router(auth_router)

get_current_user = auth_router.get_current_user
get_optional_current_user = auth_router.get_optional_current_user
require_admin = auth_router.require_admin
require_super_admin = auth_router.require_super_admin

from admin_router import create_admin_router

admin_router = create_admin_router(get_db, require_admin, require_super_admin)
app.include_router(admin_router)

from google_calendar import create_calendar_router, sync_booking_created, sync_booking_deleted

calendar_router = create_calendar_router(get_db, get_current_user)
app.include_router(calendar_router)


@app.get("/api/blackouts", tags=["Catalogue"])
async def public_list_blackouts(
    query_date: Optional[date] = Query(None, alias="date"),
    conn=Depends(get_db),
):
    """Public read-only list of scheduled room blackouts (exams, maintenance, events)."""
    rows = await conn.fetch(
        """
        SELECT rb.id, rb.room_id, r.name AS room_name,
               rb.blackout_date, rb.start_time, rb.end_time, rb.reason
        FROM room_blackouts rb
        LEFT JOIN rooms r ON rb.room_id = r.id
        WHERE ($1::date IS NULL AND rb.blackout_date >= (now() AT TIME ZONE 'Asia/Kolkata')::date)
           OR ($1::date IS NOT NULL AND rb.blackout_date = $1)
        ORDER BY rb.blackout_date ASC, rb.start_time ASC
        LIMIT 100
        """,
        query_date,
    )
    return [
        {
            "id": r["id"],
            "room_id": r["room_id"],
            "room_name": r["room_name"] or "All Rooms",
            "blackout_date": str(r["blackout_date"]),
            "start_time": str(r["start_time"]),
            "end_time": str(r["end_time"]),
            "reason": r["reason"],
        }
        for r in rows
    ]


@app.post("/api/internal/reminders/tick", tags=["System"])
async def run_internal_reminders_tick(x_internal_secret: Optional[str] = Header(default=None)):
    """
    Secret-protected endpoint for free external cron services (e.g. cron-job.org)
    on hosts without a dedicated Celery worker (such as Render Free).
    Fails closed when INTERNAL_CRON_SECRET is unset.
    """
    expected = os.getenv("INTERNAL_CRON_SECRET", "").strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="INTERNAL_CRON_SECRET is not configured.",
        )
    if not x_internal_secret or not hmac.compare_digest(x_internal_secret, expected):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")

    expiry, session_over, upcoming = await asyncio.gather(
        asyncio.to_thread(notifier.check_session_expiry_reminders),
        asyncio.to_thread(notifier.check_session_over_alerts),
        asyncio.to_thread(notifier.check_upcoming_sessions_reminder),
    )

    pruned: Optional[str] = None
    now_ist = campus_now()
    if now_ist.hour == 3 and 30 <= now_ist.minute <= 45:
        rc = await get_redis_client()
        should_prune = True
        if rc is not None:
            should_prune = bool(await rc.set(f"saraang:prune_done:{now_ist.date().isoformat()}", "1", ex=86400, nx=True))
        if should_prune:
            pruned = await asyncio.to_thread(notifier.prune_old_notifications)

    return {
        "status": "ok",
        "expiry": expiry,
        "session_over": session_over,
        "upcoming": upcoming,
        "pruned": pruned,
    }


@app.get("/api/policy", tags=["System"])
async def get_club_policy():
    """Returns club booking rules and privacy policy summary for in-app display and store review."""
    return {
        "club": "Saraang Music Club — Rishihood University",
        "updated_at": "2026-12-29",
        "booking_rules": [
            "Operating hours: 6:00 AM to 11:00 PM.",
            "Maximum 3 active bookings per member per day.",
            "Participant counts strictly follow each session type limit.",
            "Cancel bookings you will not attend so other members can use the room.",
        ],
        "privacy": {
            "auth_provider": "Google OAuth 2.0 (Rishihood University accounts only: @rishihood.edu.in and valid subdomains).",
            "data_collected": [],
            "data_sharing": "",
            "account_deletion": "Members may request data deletion by contacting Saraang Music Club leads.",
        },
    }


# ---------------------------------------------------------
# Users Endpoints
# ---------------------------------------------------------

@app.post("/api/users", response_model=UserOut, status_code=status.HTTP_201_CREATED, tags=["Users"])
async def create_user(
    user: UserCreate,
    conn=Depends(get_db),
    current_user: Dict[str, Any] = Depends(require_super_admin),
):
    """Admin-only user creation. Normal students sign in with Google SSO."""
    query = """
        INSERT INTO users (name, email, phone_number, primary_instrument, fun_tags)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, name, email, phone_number, primary_instrument, fun_tags, created_at
    """
    try:
        row = await conn.fetchrow(
            query,
            user.name,
            user.email.strip().lower(),
            user.phone_number,
            user.primary_instrument,
            user.fun_tags or [],
        )
        return dict(row)
    except asyncpg.UniqueViolationError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"User with email '{user.email}' already exists.",
        )


@app.get("/api/users", response_model=List[UserOut], tags=["Users"])
async def list_users(
    conn=Depends(get_db),
    current_user: Dict[str, Any] = Depends(require_super_admin),
):
    """Admin-only listing of registered club members (protects member phone/email PII)."""
    rows = await conn.fetch(
        "SELECT id, name, email, phone_number, primary_instrument, fun_tags, created_at FROM users ORDER BY id ASC"
    )
    return [dict(r) for r in rows]


@app.post("/api/users/push-token", tags=["Users"])
async def register_push_token(
    req: PushTokenRequest,
    conn=Depends(get_db),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Registers an Expo push notification token for the authenticated user."""
    user_id = current_user["id"]
    await conn.execute("UPDATE users SET push_token = $1 WHERE id = $2", req.push_token, user_id)
    return {
        "status": "success",
        "message": f"Push notification token registered for {current_user['name']}.",
        "user_id": user_id,
        "token": req.push_token,
    }


# ---------------------------------------------------------
# Session Policy Validation (Session A, Session B, Meeting Session)
# ---------------------------------------------------------

def validate_session_policy(
    session_name: str,
    practice_mode: Optional[str],
    instrument_rows: List[Dict[str, Any]],
) -> None:
    """
    Validates practice mode and instrument constraints based on session type:
    - Session A:
        Modes: Solo Practice, Collaborative Practice.
        Solo Practice: User wants to practice drums or electric guitar with no one else in room (1 instrument).
        Collaborative Practice: User practices with other electric guitarists or drummers (Drums or Electric Guitar only).
    - Session B:
        Modes: Collaborative Practice ONLY. (Solo Practice removed - can be done in hostel rooms).
        Acoustic Policy: Instruments limited to Session B instruments (Drums and Electric Guitar strictly prohibited).
    - Jam Session:
        Modes: Collaborative Practice ONLY.
    - Meeting Session:
        Bypasses instrument validation completely.
    """
    s_name = (session_name or "").strip().lower()
    mode = (practice_mode or "Solo Practice").strip()
    mode_lower = mode.lower()

    # 1. Meeting Session: Bypass completely
    if "meeting" in s_name:
        return

    def is_drums(name: str) -> bool:
        return "drum" in name.lower()

    def is_electric_guitar(name: str) -> bool:
        return "electric guitar" in name.lower()

    total_qty = sum(inst.get("quantity", 1) for inst in instrument_rows)

    # 2. Session A
    if s_name == "session a":
        valid_modes = ["solo practice", "collaborative practice", "collaborative jam", "full band rehearsal", "band rehearsal"]
        if mode_lower not in valid_modes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "message": f"Invalid practice mode '{mode}' for Session A.",
                    "ai_acoustics": {
                        "compatible": False,
                        "reason": "Session A only supports Solo Practice, Collaborative Practice, or Full Band Rehearsal.",
                    },
                },
            )

        if mode_lower in ["full band rehearsal", "band rehearsal"]:
            return

        # Both Solo Practice and Collaborative Practice in Session A strictly require Drums or Electric Guitar
        if mode_lower == "solo practice":
            if len(instrument_rows) != 1 or total_qty != 1:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "message": "Session A Solo Policy Violation: Solo practice requires selecting only ONE instrument.",
                        "ai_acoustics": {
                            "compatible": False,
                            "reason": "Session A Solo Policy: Solo practice requires selecting only ONE instrument (Drums or Electric Guitar).",
                        },
                    },
                )
            inst_name = instrument_rows[0].get("name", "")
            if not (is_drums(inst_name) or is_electric_guitar(inst_name)):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "message": f"Session A Solo Policy Violation: '{inst_name}' is not permitted.",
                        "ai_acoustics": {
                            "compatible": False,
                            "reason": f"Session A Solo Policy: Solo practice requires Drums or Electric Guitar only. Selected: {inst_name}",
                        },
                    },
                )
        elif mode_lower in ["collaborative practice", "collaborative jam"]:
            # In Session A Collaborative Practice, only electric guitarists and drummers are permitted
            for inst in instrument_rows:
                inst_name = inst.get("name", "")
                if not (is_drums(inst_name) or is_electric_guitar(inst_name)):
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail={
                            "message": f"Session A Policy Violation: '{inst_name}' is not permitted in Session A.",
                            "ai_acoustics": {
                                "compatible": False,
                                "reason": f"Session A only permits Drums and Electric Guitar for both Solo and Collaborative Practice. Prohibited: {inst_name}",
                            },
                        },
                    )
        return

    # 3. Session B
    if s_name == "session b":
        # Critical change: Solo Practice removed for Session B (can be done in hostel rooms)
        if mode_lower == "solo practice":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "message": "Session B does not permit Solo Practice. Solo acoustic practice can be done in hostel rooms. Session B is restricted to Collaborative Practice.",
                    "ai_acoustics": {
                        "compatible": False,
                        "reason": "Session B Policy: Solo Practice removed. Only Collaborative Practice is permitted.",
                    },
                },
            )

        if mode_lower == "full band rehearsal":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "message": "Session B does not permit Full Band Rehearsal.",
                    "ai_acoustics": {
                        "compatible": False,
                        "reason": "Session B Acoustic Policy: Full band rehearsals, drums, and electric guitar are not permitted in Session B.",
                    },
                },
            )

        valid_modes = ["collaborative practice", "collaborative jam"]
        if mode_lower not in valid_modes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "message": f"Invalid practice mode '{mode}' for Session B.",
                    "ai_acoustics": {
                        "compatible": False,
                        "reason": "Session B only supports Collaborative Practice.",
                    },
                },
            )

        # Prohibit Drums and Electric Guitar in Session B
        for inst in instrument_rows:
            inst_name = inst.get("name", "")
            if is_drums(inst_name) or is_electric_guitar(inst_name):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "message": f"Session B Acoustic Policy Violation: '{inst_name}' is not permitted.",
                        "ai_acoustics": {
                            "compatible": False,
                            "reason": f"Session B Acoustic Policy: Full band rehearsals, drums, and electric guitar are not permitted. Prohibited: {inst_name}",
                        },
                    },
                )
        return

    # 4. Jam Session: Solo Practice and Full Band Rehearsal removed; Collaborative Practice only
    if s_name == "jam session":
        if mode_lower in ["solo practice", "full band rehearsal"] or mode_lower not in ["collaborative practice", "collaborative jam"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "message": f"Jam Session does not permit '{mode}'. Only Collaborative Practice is permitted.",
                    "ai_acoustics": {
                        "compatible": False,
                        "reason": "Jam Session Policy: Solo Practice and Full Band Rehearsal are not permitted in Jam Session. Only Collaborative Practice is supported.",
                    },
                },
            )

        total_qty = sum(inst.get("quantity", 1) for inst in instrument_rows)
        if total_qty > 8:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "message": f"Constraint For Jam Session Max: 8. Total instruments selected ({total_qty}) exceeds the maximum constraint of 8.",
                    "ai_acoustics": {
                        "compatible": False,
                        "reason": f"Jam Session constraint violation: Maximum 8 instruments permitted for jam session. Selected: {total_qty}",
                    },
                },
            )
        return

    # 5. Recording Session
    # No rehearsal, just recording.
    # Two options:
    # 1) Solo Recording: record solo instrument (exactly 1 instrument selected)
    # 2) Group Recording: record with multiple instruments (one user books for all, max 4)
    # Any instrument can be chosen.
    if s_name == "recording session":
        is_solo = mode_lower in ["solo recording", "solo", "record solo instrument", "solo practice"]
        is_group = mode_lower in ["group recording", "group", "record with multiple instruments", "collaborative recording"]

        if not (is_solo or is_group):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "message": f"Recording Session only supports 'Solo Recording' or 'Group Recording'. Invalid mode: '{mode}'.",
                    "ai_acoustics": {
                        "compatible": False,
                        "reason": f"Recording Session Policy: Solo Recording and Group Recording are the only permitted options. Received: '{mode}'.",
                    },
                },
            )

        if is_solo:
            if len(instrument_rows) != 1 or total_qty != 1:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "message": "Recording Session Solo Policy Violation: Solo Recording requires selecting exactly ONE instrument.",
                        "ai_acoustics": {
                            "compatible": False,
                            "reason": f"Solo Recording requires exactly one instrument. Selected: {total_qty}",
                        },
                    },
                )
            return

        if is_group:
            if total_qty < 1:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "message": "Recording Session Group Policy Violation: Group Recording requires selecting at least one instrument.",
                        "ai_acoustics": {
                            "compatible": False,
                            "reason": "Group Recording requires at least one instrument selected.",
                        },
                    },
                )
            if total_qty > 4:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "message": f"Constraint For Recording Session Max: 4. Total instruments selected ({total_qty}) exceeds the maximum constraint of 4.",
                        "ai_acoustics": {
                            "compatible": False,
                            "reason": f"Recording Session constraint violation: Maximum 4 instruments permitted for recording session. Selected: {total_qty}",
                        },
                    },
                )
            return


# ---------------------------------------------------------
# Rooms, Session Types & Instruments Endpoints
# ---------------------------------------------------------

@app.get("/api/sessions/live", tags=["Catalogue", "Dashboard"])
async def get_live_sessions_status(conn=Depends(get_db)):
    """
    Returns real-time rehearsal occupancy and telemetry categorised strictly by SESSION,
    polling-compatible for the mobile app home screen (every 30s).
    """
    sessions = await conn.fetch(
        "SELECT id, name, participant_limit, is_strict_lockdown FROM session_types ORDER BY id ASC"
    )

    current_time_bookings = await conn.fetch(
        """
        SELECT 
            b.id AS booking_id, b.session_type_id, b.participant_count,
            b.start_time, b.end_time, b.practice_mode,
            u.name AS user_name, s.name AS session_name
        FROM bookings b
        JOIN users u ON b.user_id = u.id
        JOIN session_types s ON b.session_type_id = s.id
        WHERE b.booking_date = (now() AT TIME ZONE 'Asia/Kolkata')::date
          AND b.status = 'Confirmed'
          AND (now() AT TIME ZONE 'Asia/Kolkata')::time BETWEEN b.start_time AND b.end_time
        """
    )
    active_by_session = {b["session_type_id"]: dict(b) for b in current_time_bookings}

    result = []
    for s in sessions:
        s_dict = dict(s)
        session_id = s["id"]
        active_db = active_by_session.get(session_id)
        is_occupied = active_db is not None
        current_session = None

        if active_db:
            current_session = {
                "booking_id": active_db["booking_id"],
                "session_type": active_db["session_name"],
                "practice_mode": active_db.get("practice_mode", "Solo Practice"),
                "user_name": active_db["user_name"],
                "start_time": str(active_db["start_time"]),
                "end_time": str(active_db["end_time"]),
                "participant_count": active_db["participant_count"],
            }

        s_dict["status"] = "On Air" if is_occupied else "Available"
        s_dict["is_occupied"] = is_occupied
        s_dict["current_session"] = current_session
        result.append(s_dict)

    return {
        "timestamp": datetime.utcnow().isoformat(),
        "total_sessions": len(sessions),
        "occupied_count": sum(1 for s in result if s["is_occupied"]),
        "sessions": result,
    }


@app.get("/api/rooms/live", tags=["Catalogue", "Dashboard"])
async def get_live_rooms_status(conn=Depends(get_db)):
    """
    Returns real-time occupancy status for all rooms in a clean, minimalistic format,
    polling-compatible for the mobile app home screen (every 30s).
    """
    rooms = await conn.fetch("SELECT id, name, base_capacity, max_decibel_threshold, echo_factor FROM rooms ORDER BY id ASC")
    
    current_time_bookings = await conn.fetch(
        """
        SELECT 
            b.id AS booking_id, b.room_id, b.participant_count,
            b.start_time, b.end_time, b.practice_mode,
            u.name AS user_name, s.name AS session_name
        FROM bookings b
        JOIN users u ON b.user_id = u.id
        JOIN session_types s ON b.session_type_id = s.id
        WHERE b.booking_date = (now() AT TIME ZONE 'Asia/Kolkata')::date
          AND b.status = 'Confirmed'
          AND (now() AT TIME ZONE 'Asia/Kolkata')::time BETWEEN b.start_time AND b.end_time
        """
    )
    active_by_room = {b["room_id"]: dict(b) for b in current_time_bookings}
    
    result = []
    for r in rooms:
        r_dict = dict(r)
        room_id = r["id"]
        
        # Check Redis cached state first
        redis_state = await NowPlayingCache.get_room_state(room_id)
        active_db = active_by_room.get(room_id)
        
        is_occupied = redis_state is not None or active_db is not None
        current_session = None
        
        if redis_state:
            current_session = {
                "booking_id": redis_state.get("booking_id"),
                "session_type": redis_state.get("session_type"),
                "practice_mode": redis_state.get("practice_mode", "Solo Practice"),
                "user_name": redis_state.get("user_name"),
                "start_time": redis_state.get("start_time"),
                "end_time": redis_state.get("end_time"),
                "participant_count": redis_state.get("participant_count"),
            }
        elif active_db:
            current_session = {
                "booking_id": active_db["booking_id"],
                "session_type": active_db["session_name"],
                "practice_mode": active_db.get("practice_mode", "Solo Practice"),
                "user_name": active_db["user_name"],
                "start_time": str(active_db["start_time"]),
                "end_time": str(active_db["end_time"]),
                "participant_count": active_db["participant_count"],
            }
            
        r_dict["status"] = "Occupied" if is_occupied else "Available"
        r_dict["is_occupied"] = is_occupied
        r_dict["current_session"] = current_session
        result.append(r_dict)
        
    return {
        "timestamp": datetime.utcnow().isoformat(),
        "total_rooms": len(rooms),
        "occupied_count": sum(1 for r in result if r["is_occupied"]),
        "rooms": result,
    }

@app.get("/api/rooms", response_model=List[RoomOut], tags=["Catalogue"])
async def list_rooms(conn=Depends(get_db)):
    """Lists all music practice rooms and acoustic parameters."""
    rows = await conn.fetch("SELECT id, name, base_capacity, max_decibel_threshold, echo_factor FROM rooms ORDER BY id ASC")
    return [dict(r) for r in rows]


@app.get("/api/rooms/{room_id}/schedule", tags=["Catalogue"])
async def get_room_schedule(
    room_id: int,
    query_date: date = Query(default_factory=campus_today),
    conn=Depends(get_db),
):
    """Fetches confirmed bookings for a specific room on a given date."""
    room = await conn.fetchrow("SELECT id, name FROM rooms WHERE id = $1", room_id)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    bookings = await conn.fetch(
        """
        SELECT b.id, b.start_time, b.end_time, b.participant_count, s.name AS session_type
        FROM bookings b
        JOIN session_types s ON b.session_type_id = s.id
        WHERE b.room_id = $1
          AND b.booking_date = $2
          AND b.status = 'Confirmed'
        ORDER BY b.start_time ASC
        """,
        room_id,
        query_date,
    )
    return {
        "room_id": room_id,
        "room_name": room["name"],
        "date": query_date,
        "confirmed_slots": [dict(b) for b in bookings],
    }


@app.get("/api/session-types", response_model=List[SessionTypeOut], tags=["Catalogue"])
async def list_session_types(conn=Depends(get_db)):
    """Lists all session types and lockdown constraints."""
    rows = await conn.fetch("SELECT id, name, participant_limit, is_strict_lockdown FROM session_types ORDER BY id ASC")
    return [dict(r) for r in rows]


@app.get("/api/instruments", response_model=List[InstrumentOut], tags=["Catalogue"])
async def list_instruments(conn=Depends(get_db)):
    """Lists the acoustic instrument catalogue."""
    rows = await conn.fetch("SELECT id, name, category, base_decibels, frequency_band FROM instruments ORDER BY id ASC")
    return [dict(r) for r in rows]


@app.get(
    "/api/sessions/{session_type_id}/slots",
    response_model=SessionSlotsResponse,
    tags=["Catalogue", "Bookings"],
)
async def get_session_slots_availability(
    session_type_id: int,
    query_date: date = Query(default_factory=campus_today, alias="date"),
    conn=Depends(get_db),
):
    """
    Returns hour-by-hour slot availability for a session type between 6:00 AM and 11:00 PM.
    Enforces:
    - Session A vs Session B collision prevention: slots booked by another session type are Reserved.
    - Jam Session Exclusivity: slots reserved by Jam Session strictly belong to Jam Session and cannot be booked in Session A or Session B Collaborative Practice.
    - Solo Practice exclusivity: slots with Solo Practice are locked/Reserved.
    - Collaborative Practice capacity: slots track current participant count and instrument summary.
    """
    session_row = await conn.fetchrow(
        "SELECT id, name, participant_limit, is_strict_lockdown FROM session_types WHERE id = $1",
        session_type_id,
    )
    if not session_row:
        raise HTTPException(status_code=404, detail="Session type not found")

    session_limit = session_row["participant_limit"]
    current_session_name = session_row["name"]

    # Fetch all confirmed bookings for this date with session info and instruments
    confirmed_rows = await conn.fetch(
        """
        SELECT b.id AS booking_id, b.session_type_id, b.room_id, b.start_time, b.end_time,
               b.practice_mode, b.participant_count,
               s.name AS session_name, s.participant_limit,
               i.name AS instrument_name, bi.quantity AS instrument_qty
        FROM bookings b
        JOIN session_types s ON b.session_type_id = s.id
        LEFT JOIN booking_instruments bi ON b.id = bi.booking_id
        LEFT JOIN instruments i ON bi.instrument_id = i.id
        WHERE b.booking_date = $1
          AND b.status = 'Confirmed'
        ORDER BY b.start_time ASC, b.id ASC
        """,
        query_date,
    )

    # Group rows by booking_id
    bookings_map: Dict[int, Dict[str, Any]] = {}
    for r in confirmed_rows:
        bid = r["booking_id"]
        if bid not in bookings_map:
            bookings_map[bid] = {
                "booking_id": bid,
                "session_type_id": r["session_type_id"],
                "session_name": r["session_name"],
                "participant_limit": r["participant_limit"],
                "start_time": r["start_time"],
                "end_time": r["end_time"],
                "practice_mode": (r["practice_mode"] or "Solo Practice").strip(),
                "participant_count": r["participant_count"],
                "instruments": [],
            }
        if r["instrument_name"]:
            bookings_map[bid]["instruments"].append({
                "name": r["instrument_name"],
                "qty": r["instrument_qty"] or 1,
            })

    all_confirmed = list(bookings_map.values())

    blackout_rows = await conn.fetch(
        """
        SELECT room_id, start_time, end_time, reason
        FROM room_blackouts
        WHERE blackout_date = $1 AND room_id IS NULL
        """,
        query_date,
    )

    slots: List[SlotAvailability] = []
    # Operating hours: strictly 6:00 AM to 11:00 PM (17 1-hour slots: 06:00 to 23:00)
    for hour in range(6, 23):
        start_t = time(hour, 0, 0)
        end_t = time(hour + 1, 0, 0)

        # 12-hour format label e.g. "06:00 AM - 07:00 AM", "12:00 PM - 01:00 PM"
        start_period = "AM" if hour < 12 else "PM"
        end_period = "AM" if (hour + 1) < 12 else "PM"
        start_12 = hour if 1 <= hour <= 12 else (hour - 12 if hour > 12 else 12)
        end_12 = (hour + 1) if 1 <= (hour + 1) <= 12 else ((hour + 1) - 12 if (hour + 1) > 12 else 12)
        label = f"{start_12:02d}:00 {start_period} - {end_12:02d}:00 {end_period}"

        # Block past dates and slots that have already ended today (campus IST)
        now_ist = campus_now()
        if query_date < now_ist.date() or (query_date == now_ist.date() and end_t <= now_ist.time()):
            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=False,
                    status="Past Date" if query_date < now_ist.date() else "Passed",
                    current_participants=0,
                    max_participants=session_limit,
                    instruments_summary=[],
                    collaborative_open=False,
                    has_solo=False,
                    booked_session_name=None,
                    active_session_name=None,
                )
            )
            continue

        # Check campus-wide blackout window first
        active_blackout = next(
            (bo for bo in blackout_rows if bo["start_time"] < end_t and bo["end_time"] > start_t),
            None,
        )
        if active_blackout:
            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=False,
                    status=f"Blocked: {active_blackout['reason']}",
                    current_participants=0,
                    max_participants=session_limit,
                    instruments_summary=[],
                    collaborative_open=False,
                    has_solo=False,
                    booked_session_name=None,
                    active_session_name=None,
                )
            )
            continue

        # Bookings overlapping this hour
        slot_bookings = [
            b for b in all_confirmed
            if b["start_time"] < end_t and b["end_time"] > start_t
        ]

        if not slot_bookings:
            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=True,
                    status="Available",
                    current_participants=0,
                    max_participants=session_limit,
                    instruments_summary=[],
                    collaborative_open=True,
                    has_solo=False,
                    booked_session_name=None,
                    active_session_name=None,
                )
            )
            continue

        # Check if this slot is reserved by a Recording Session:
        # A Recording Session slot is COMPLETELY ISOLATED. No other session can join or collide here.
        is_rec_in_slot = any(
            b["session_type_id"] == 4
            or "recording" in (b["session_name"] or "").lower()
            or "recording" in (b["practice_mode"] or "").lower()
            for b in slot_bookings
        )
        if is_rec_in_slot and session_type_id != 4:
            total_slot_p = sum(b["participant_count"] for b in slot_bookings)
            rec_inst_counts: Dict[str, int] = {}
            for b in slot_bookings:
                for inst in b["instruments"]:
                    rec_inst_counts[inst["name"]] = rec_inst_counts.get(inst["name"], 0) + inst["qty"]
            rec_inst_summary = [f"{name} ({qty})" for name, qty in rec_inst_counts.items()]

            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=False,
                    status="Reserved (Recording Session)",
                    current_participants=total_slot_p,
                    max_participants=4,
                    instruments_summary=rec_inst_summary,
                    collaborative_open=False,
                    has_solo=False,
                    booked_session_name="Recording Session",
                    active_session_name="Recording Session",
                )
            )
            continue

        # Check if this slot is reserved by a Full Band Rehearsal:
        # Full Band Rehearsal is strictly reserved for Session A and is NOT a collaborative practice.
        # No one else can join it from the slots.
        is_full_band_in_slot = any(
            "full band" in (b["practice_mode"] or "").lower()
            or "band rehearsal" in (b["practice_mode"] or "").lower()
            for b in slot_bookings
        )
        if is_full_band_in_slot:
            total_slot_p = sum(b["participant_count"] for b in slot_bookings)
            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=False,
                    status="Reserved (Full Band Rehearsal)",
                    current_participants=total_slot_p,
                    max_participants=11,
                    instruments_summary=[f"Full Band ({total_slot_p} participants)"],
                    collaborative_open=False,
                    has_solo=True,
                    booked_session_name="Session A",
                    active_session_name="Full Band Rehearsal",
                )
            )
            continue

        # Check if this slot is reserved by a Jam Session:
        # A Jam Session slot strictly belongs to Jam Session and is NEVER joinable by Session A or B.
        is_jam_in_slot = any(
            b["session_type_id"] == 3
            or "jam" in (b["session_name"] or "").lower()
            or "jam" in (b["practice_mode"] or "").lower()
            for b in slot_bookings
        )

        # For Session A: If slot has instruments other than drums or electric guitar (e.g. Bass, Vocals, Synth), it's a Jam Session
        if current_session_name.lower() == "session a" and not is_jam_in_slot:
            for b in slot_bookings:
                if b["session_type_id"] == 4:
                    continue
                for inst in b["instruments"]:
                    n = inst["name"].lower()
                    if not ("drum" in n or "electric guitar" in n):
                        is_jam_in_slot = True
                        break
                if is_jam_in_slot:
                    break

        if is_jam_in_slot and session_type_id != 3:
            total_slot_p = sum(b["participant_count"] for b in slot_bookings)
            jam_inst_counts: Dict[str, int] = {}
            for b in slot_bookings:
                for inst in b["instruments"]:
                    jam_inst_counts[inst["name"]] = jam_inst_counts.get(inst["name"], 0) + inst["qty"]
            jam_inst_summary = [f"{name} ({qty})" for name, qty in jam_inst_counts.items()]

            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=False,
                    status="Reserved (Jam Session)",
                    current_participants=total_slot_p,
                    max_participants=8,
                    instruments_summary=jam_inst_summary,
                    collaborative_open=False,
                    has_solo=False,
                    booked_session_name="Jam Session",
                    active_session_name="Jam Session",
                )
            )
            continue

        # Check for collision with another session type
        different_session_bookings = [
            b for b in slot_bookings
            if b["session_type_id"] != session_type_id
        ]

        if different_session_bookings:
            booked_s_name = different_session_bookings[0]["session_name"]
            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=False,
                    status=f"Reserved ({booked_s_name})",
                    current_participants=sum(b["participant_count"] for b in different_session_bookings),
                    max_participants=different_session_bookings[0]["participant_limit"],
                    instruments_summary=[],
                    collaborative_open=False,
                    has_solo=any(b["practice_mode"].lower() == "solo practice" for b in different_session_bookings),
                    booked_session_name=booked_s_name,
                    active_session_name=booked_s_name,
                )
            )
            continue

        # All bookings in this slot belong to this session type
        has_solo = any(
            b["practice_mode"].lower() in ["solo practice", "solo recording", "solo", "record solo instrument"]
            for b in slot_bookings
        )
        current_p = sum(b["participant_count"] for b in slot_bookings)

        # Aggregate instruments summary
        inst_counts: Dict[str, int] = {}
        for b in slot_bookings:
            for inst in b["instruments"]:
                inst_counts[inst["name"]] = inst_counts.get(inst["name"], 0) + inst["qty"]
        instruments_summary = [f"{name} ({qty})" for name, qty in inst_counts.items()]

        if current_session_name.lower() == "jam session":
            # For Jam Session: One user selects all the instruments being used and books everything for everyone.
            # If a Jam session is going on in a slot by User A, User B cannot select that slot; they need to select a different one.
            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=False,
                    status="Reserved (Jam Session)",
                    current_participants=current_p,
                    max_participants=session_limit,
                    instruments_summary=instruments_summary,
                    collaborative_open=False,
                    has_solo=False,
                    booked_session_name=current_session_name,
                    active_session_name=current_session_name,
                )
            )
            continue

        if current_session_name.lower() == "recording session":
            # For Recording Session: Completely isolated studio session.
            # If a Recording session is booked in a slot, no other user can book or join this slot.
            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=False,
                    status="Reserved (Recording Session)",
                    current_participants=current_p,
                    max_participants=session_limit,
                    instruments_summary=instruments_summary,
                    collaborative_open=False,
                    has_solo=has_solo,
                    booked_session_name=current_session_name,
                    active_session_name=current_session_name,
                )
            )
            continue

        if current_session_name.lower() == "meeting session":
            # For Meeting Session: Exclusive room reservation.
            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=False,
                    status=f"Reserved ({slot_bookings[0]['session_name']})",
                    current_participants=current_p,
                    max_participants=session_limit,
                    instruments_summary=[],
                    collaborative_open=False,
                    has_solo=False,
                    booked_session_name=slot_bookings[0]["session_name"],
                    active_session_name=slot_bookings[0]["session_name"],
                )
            )
            continue

        if has_solo:
            # Solo Practice: room exclusively locked
            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=False,
                    status="Reserved (Solo)",
                    current_participants=current_p,
                    max_participants=session_limit,
                    instruments_summary=instruments_summary,
                    collaborative_open=False,
                    has_solo=True,
                    booked_session_name=current_session_name,
                    active_session_name=current_session_name,
                )
            )
        elif current_p >= session_limit:
            # Collaborative Practice slot is full
            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=False,
                    status=f"Full ({current_p}/{session_limit})",
                    current_participants=current_p,
                    max_participants=session_limit,
                    instruments_summary=instruments_summary,
                    collaborative_open=False,
                    has_solo=False,
                    booked_session_name=current_session_name,
                    active_session_name=current_session_name,
                )
            )
        else:
            # Collaborative Practice slot has room for more participants!
            slots.append(
                SlotAvailability(
                    start_time=str(start_t),
                    end_time=str(end_t),
                    label=label,
                    is_available=True,
                    status=f"{current_p}/{session_limit} Playing",
                    current_participants=current_p,
                    max_participants=session_limit,
                    instruments_summary=instruments_summary,
                    collaborative_open=True,
                    has_solo=False,
                    booked_session_name=current_session_name,
                    active_session_name=current_session_name,
                )
            )

    return SessionSlotsResponse(
        session_type_id=session_type_id,
        session_name=current_session_name,
        date=str(query_date),
        operating_hours="06:00 - 23:00",
        slots=slots,
    )


# ---------------------------------------------------------
# AI Acoustic Compatibility Check (Dry Run)
# ---------------------------------------------------------

@app.post("/api/bookings/acoustic-check", response_model=AcousticEvaluation, tags=["AI Engine"])
async def check_acoustic_compatibility(
    req: AcousticCheckRequest,
    conn=Depends(get_db),
):
    """
    Evaluates the acoustic and frequency compatibility of a planned booking
    without creating a database record. Supports automatic candidate room evaluation.
    """
    # 1. Fetch Session Type
    st_row = await conn.fetchrow(
        "SELECT id, name, participant_limit, is_strict_lockdown FROM session_types WHERE id = $1",
        req.session_type_id,
    )
    if not st_row:
        raise HTTPException(status_code=404, detail="Session type not found")
    session_rules = SessionTypeRules(**dict(st_row))

    # 2. Fetch Instruments Profiles
    instrument_profiles: List[InstrumentAcousticProfile] = []
    inst_rows: List[Dict[str, Any]] = []
    if req.instruments:
        inst_ids = [item.instrument_id for item in req.instruments]
        qty_map = {item.instrument_id: item.quantity for item in req.instruments}

        rows = await conn.fetch(
            "SELECT id, name, category, base_decibels, frequency_band FROM instruments WHERE id = ANY($1::int[])",
            inst_ids,
        )
        inst_rows = [dict(r, quantity=qty_map.get(r["id"], 1)) for r in rows]
        for r in rows:
            instrument_profiles.append(
                InstrumentAcousticProfile(
                    id=r["id"],
                    name=r["name"],
                    category=r["category"],
                    base_decibels=r["base_decibels"],
                    frequency_band=r["frequency_band"],
                    quantity=qty_map.get(r["id"], 1),
                )
            )

    # 3. Session & Practice Mode Policy Check
    validate_session_policy(session_rules.name, req.practice_mode, inst_rows)

    # 4. Fetch Candidate Rooms (Automatic room evaluation only - manual selection removed)
    p_mode_lower = (req.practice_mode or "Solo Practice").strip().lower()
    all_rooms_rows = await conn.fetch(
        "SELECT id, name, base_capacity, max_decibel_threshold, echo_factor FROM rooms ORDER BY id ASC"
    )
    all_rooms = [dict(r) for r in all_rooms_rows]
    if p_mode_lower == "solo practice":
        candidate_rooms = [r for r in all_rooms if "jam pod" not in r["name"].lower()]
    else:
        candidate_rooms = all_rooms

    s_name_lower = session_rules.name.lower()
    is_bypassed = s_name_lower == "meeting session" or (s_name_lower == "session a" and p_mode_lower in ["full band rehearsal", "band rehearsal"])

    first_room = candidate_rooms[0] if candidate_rooms else {"max_decibel_threshold": 115, "echo_factor": 1.0}
    if is_bypassed:
        return AcousticEvaluation(
            compatible=True,
            total_decibels=35.0,
            effective_decibels=35.0,
            max_allowed_decibels=float(first_room["max_decibel_threshold"]),
            echo_factor=first_room["echo_factor"],
            is_strict_lockdown=session_rules.is_strict_lockdown,
            frequency_band_distribution={},
            frequency_collisions=[],
            warnings=[],
            rejection_reasons=[],
        )

    last_eval = None
    for r in candidate_rooms:
        r_profile = RoomAcousticProfile(**r)
        eval_res = evaluate_acoustic_compatibility(
            room=r_profile,
            instruments=instrument_profiles,
            session_type=session_rules,
        )
        if eval_res.compatible:
            return eval_res
        last_eval = eval_res

    return last_eval or AcousticEvaluation(
        compatible=False,
        total_decibels=0.0,
        effective_decibels=0.0,
        max_allowed_decibels=0.0,
        echo_factor=1.0,
        is_strict_lockdown=session_rules.is_strict_lockdown,
        frequency_band_distribution={},
        frequency_collisions=[],
        warnings=[],
        rejection_reasons=["No candidate rooms can handle the acoustic load of the selected instruments."],
    )


# ---------------------------------------------------------
# Bookings Endpoints
# ---------------------------------------------------------

@app.post("/api/bookings", response_model=BookingOut, status_code=status.HTTP_201_CREATED, tags=["Bookings"])
async def create_booking(
    booking: BookingCreate,
    conn=Depends(get_db),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Creates a new room booking for the authenticated user while validating:
    1. Daily Booking Limit: Maximum 3 active bookings per user per day.
    2. Capacity Enforcement: Participant count <= session type limit.
    3. Session Mode & Instrument Policies: Strict single-instrument Solo Practice, Session B acoustic limits.
    4. Auto-Room Assignment: Best-fit room selection (acoustic checks are warning-only).
    5. Room Availability: Slot collision checks and database safety.
    """
    acting_user_id = current_user["id"]
    if booking.end_time <= booking.start_time:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="end_time must be strictly greater than start_time.",
        )

    # Reject past dates and slots that have already ended today (campus IST)
    now_ist = campus_now()
    if booking.booking_date < now_ist.date():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot book a slot for a past date. Please choose today or a future date.",
        )
    if booking.booking_date == now_ist.date() and booking.end_time <= now_ist.time():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This time slot has already passed. Please choose an upcoming slot.",
        )

    # ---------------------------------------------------------
    # OPERATING HOURS ENFORCEMENT: 6:00 AM to 11:00 PM (06:00 to 23:00)
    # ---------------------------------------------------------
    OPEN_TIME = time(6, 0, 0)
    CLOSE_TIME = time(23, 0, 0)

    if booking.start_time < OPEN_TIME or booking.end_time > CLOSE_TIME:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The rehearsal hub is open only from 6:00 AM to 11:00 PM (06:00 to 23:00).",
        )

    # ---------------------------------------------------------
    # RULE 1: Enforce Daily User Booking Limit (Limit: 3/day)
    # ---------------------------------------------------------
    active_user_bookings = await conn.fetchval(
        """
        SELECT COUNT(*) 
        FROM bookings 
        WHERE user_id = $1 
          AND booking_date = $2 
          AND status != 'Cancelled'
        """,
        acting_user_id,
        booking.booking_date,
    )
    if active_user_bookings >= 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"User already has 3 active bookings on {booking.booking_date}. Daily limit of 3 bookings reached.",
        )

    # ---------------------------------------------------------
    # RULE 2: User & Session Type Validation
    # ---------------------------------------------------------
    user_row = await conn.fetchrow("SELECT id, name, email, push_token FROM users WHERE id = $1", acting_user_id)
    if not user_row:
        raise HTTPException(status_code=404, detail="User not found")

    session_row = await conn.fetchrow(
        "SELECT id, name, participant_limit, is_strict_lockdown FROM session_types WHERE id = $1",
        booking.session_type_id,
    )
    if not session_row:
        raise HTTPException(status_code=404, detail="Session type not found")

    p_mode_lower = (booking.practice_mode or "Solo Practice").strip().lower()
    is_full_band = session_row["name"].lower() == "session a" and p_mode_lower in ["full band rehearsal", "band rehearsal"]
    effective_limit = 11 if is_full_band else session_row["participant_limit"]

    if booking.participant_count > effective_limit:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Participant count ({booking.participant_count}) exceeds limit ({effective_limit}) for session '{session_row['name']}'.",
        )

    # ---------------------------------------------------------
    # RULE 3: Session Policy Validation
    # ---------------------------------------------------------
    instrument_profiles: List[InstrumentAcousticProfile] = []
    inst_rows: List[Dict[str, Any]] = []
    qty_map = {item.instrument_id: item.quantity for item in booking.instruments}

    if booking.instruments:
        inst_ids = list(qty_map.keys())
        rows = await conn.fetch(
            "SELECT id, name, category, base_decibels, frequency_band FROM instruments WHERE id = ANY($1::int[])",
            inst_ids,
        )
        inst_rows = [dict(r, quantity=qty_map.get(r["id"], 1)) for r in rows]
        for r in rows:
            instrument_profiles.append(
                InstrumentAcousticProfile(
                    id=r["id"],
                    name=r["name"],
                    category=r["category"],
                    base_decibels=r["base_decibels"],
                    frequency_band=r["frequency_band"],
                    quantity=qty_map[r["id"]],
                )
            )

    # Enforce Session A / Session B / Meeting Session mode & instrument constraints
    validate_session_policy(session_row["name"], booking.practice_mode, inst_rows)

    # ---------------------------------------------------------
    # RULE 4: Slot Concurrency, Isolation & Capacity Enforcement
    # ---------------------------------------------------------
    # Check existing confirmed bookings in this slot
    existing_slot_bookings = await conn.fetch(
        """
        SELECT b.id, b.session_type_id, b.room_id, b.practice_mode, b.participant_count,
               s.name AS session_name, s.participant_limit
        FROM bookings b
        JOIN session_types s ON b.session_type_id = s.id
        WHERE b.booking_date = $1
          AND b.status = 'Confirmed'
          AND (b.start_time < $3 AND b.end_time > $2)
        """,
        booking.booking_date,
        booking.start_time,
        booking.end_time,
    )

    all_rooms_rows = await conn.fetch(
        "SELECT id, name, base_capacity, max_decibel_threshold, echo_factor FROM rooms ORDER BY id ASC"
    )
    all_rooms = [dict(r) for r in all_rooms_rows]
    p_mode_lower = (booking.practice_mode or "Solo Practice").strip().lower()
    assigned_room = None
    chosen_evaluation = None

    if booking.session_type_id == 4:
        is_solo_req = p_mode_lower in ["solo recording", "solo", "record solo instrument", "solo practice"]
        if is_solo_req and booking.participant_count != 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Solo Recording requires exactly 1 participant.",
            )
        if booking.participant_count > 4:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Constraint For Recording Session Max: 4. Requested participant count ({booking.participant_count}) exceeds the maximum constraint of 4.",
            )

    if p_mode_lower in ["full band rehearsal", "band rehearsal"] and session_row["name"].lower() != "session a":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Full Band Rehearsal is strictly reserved for Session A only.",
        )

    if existing_slot_bookings:
        # Check 1: Recording Session Complete Isolation
        is_recording_in_slot = any(
            b["session_type_id"] == 4
            or "recording" in (b["session_name"] or "").lower()
            or "recording" in (b["practice_mode"] or "").lower()
            for b in existing_slot_bookings
        )
        if is_recording_in_slot and booking.session_type_id != 4:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Collision Violation: Slot {booking.start_time} - {booking.end_time} is reserved for Recording Session. Recording sessions are completely isolated studio sessions and do not permit other sessions or musicians.",
            )

        if booking.session_type_id == 4:
            booked_name = existing_slot_bookings[0]["session_name"]
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Collision Violation: Slot {booking.start_time} - {booking.end_time} is already booked ({booked_name}). Recording sessions require complete studio isolation and cannot share a slot with any other session or musicians.",
            )

        if session_row["name"].lower() == "meeting session":
            booked_name = existing_slot_bookings[0]["session_name"]
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Collision Violation: Slot {booking.start_time} - {booking.end_time} is already booked ({booked_name}). Meeting sessions require an exclusive room reservation.",
            )

        # Check 2: Jam Session Exclusivity & Session Collision Prevention
        # If a slot is reserved by Jam Session, it strictly belongs to Jam Session:
        # While in Session A's or Session B's collaborative practice you cannot book a slot reserved by Jam Session.
        is_jam_in_slot = any(
            b["session_type_id"] == 3
            or "jam" in (b["session_name"] or "").lower()
            or "jam" in (b["practice_mode"] or "").lower()
            for b in existing_slot_bookings
        )
        if is_jam_in_slot and booking.session_type_id != 3:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Collision Violation: Slot {booking.start_time} - {booking.end_time} is reserved by a Jam Session. While being in {session_row['name']}'s collaborative practice you cannot book the slot that Jam Session has reserved. If a slot is reserved by a Jam Session, it only belongs to it.",
            )

        if booking.session_type_id == 3:
            other_sessions = [b for b in existing_slot_bookings if b["session_type_id"] != 3]
            if other_sessions:
                other_name = other_sessions[0]["session_name"]
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Collision Violation: Slot {booking.start_time} - {booking.end_time} is already booked for {other_name}. Jam Session cannot book a slot reserved by {other_name}.",
                )
            # If a Jam session is going on in a slot by User A, User B cannot select that slot they need to select a different one.
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Collision Violation: Slot {booking.start_time} - {booking.end_time} is already booked by another user. In Jam Session, one user books everything for everyone. If a Jam session is going on in a slot by User A, User B cannot select that slot they need to select a different one.",
            )

        different_sessions = [b for b in existing_slot_bookings if b["session_type_id"] != booking.session_type_id]
        if different_sessions:
            other_name = different_sessions[0]["session_name"]
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Collision Violation: Slot {booking.start_time} - {booking.end_time} is already booked for {other_name}. Only {session_row['name']} instrumentalists can play in this slot.",
            )

        # Check: Full Band Rehearsal Exclusivity
        is_full_band_in_slot = any(
            "full band" in (b["practice_mode"] or "").lower()
            or "band rehearsal" in (b["practice_mode"] or "").lower()
            for b in existing_slot_bookings
        )
        if is_full_band_in_slot:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Collision Violation: Slot {booking.start_time} - {booking.end_time} is reserved for Full Band Rehearsal. Full Band Rehearsal is an exclusive practice mode and no other musicians can join this slot.",
            )

        if p_mode_lower in ["full band rehearsal", "band rehearsal"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Collision Violation: Full Band Rehearsal requires an empty room. Slot {booking.start_time} - {booking.end_time} already has active bookings.",
            )

        # Check 3: Solo Exclusivity
        has_solo_in_slot = any(
            b["practice_mode"].lower() in ["solo practice", "solo recording", "solo", "record solo instrument"]
            for b in existing_slot_bookings
        )
        if has_solo_in_slot:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This slot is reserved for Solo Practice with no other musicians permitted in the room.",
            )

        if p_mode_lower in ["solo practice", "solo recording", "solo", "record solo instrument"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Solo mode requires an empty room. This slot already has active musicians.",
            )

        # Check 3: Participant Capacity in Slot
        current_participants = sum(b["participant_count"] for b in existing_slot_bookings)
        if current_participants + booking.participant_count > session_row["participant_limit"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Slot capacity reached: {current_participants}/{session_row['participant_limit']} participants already booked for this slot.",
            )

        # Re-use the assigned room for the collaborative session
        existing_room_id = existing_slot_bookings[0]["room_id"]
        assigned_room = next((r for r in all_rooms if r["id"] == existing_room_id), all_rooms[0])

    # ---------------------------------------------------------
    # Auto-Room Assignment & Acoustic Validation (CRITICAL)
    # ---------------------------------------------------------
    if not assigned_room:
        # Find rooms already booked for the requested date and time slot
        busy_rows = await conn.fetch(
            """
            SELECT room_id FROM bookings
            WHERE booking_date = $1
              AND status != 'Cancelled'
              AND (start_time < $3 AND end_time > $2)
            """,
            booking.booking_date,
            booking.start_time,
            booking.end_time,
        )
        busy_room_ids = {r["room_id"] for r in busy_rows}

        # Exclude rooms blocked by admin/lead blackout windows (maintenance, exams, events)
        blackout_rows = await conn.fetch(
            """
            SELECT room_id, reason FROM room_blackouts
            WHERE blackout_date = $1
              AND (start_time < $3 AND end_time > $2)
            """,
            booking.booking_date,
            booking.start_time,
            booking.end_time,
        )
        if blackout_rows:
            blackout_all = any(b["room_id"] is None for b in blackout_rows)
            if blackout_all:
                reason = blackout_rows[0]["reason"]
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Rooms are unavailable during this slot due to a scheduled blackout: {reason}",
                )
            for b in blackout_rows:
                busy_room_ids.add(b["room_id"])

        available_rooms = [r for r in all_rooms if r["id"] not in busy_room_ids]

        # Jam Pod Constraint: If Solo Practice, filter out "Jam Pod" rooms from available pool
        if p_mode_lower == "solo practice":
            candidate_rooms = [r for r in available_rooms if "jam pod" not in r["name"].lower()]
        else:
            candidate_rooms = list(available_rooms)

        # Capacity check: room must be able to accommodate requested participants
        s_name_lower = session_row["name"].lower()
        is_full_band_req = s_name_lower == "session a" and p_mode_lower in ["full band rehearsal", "band rehearsal"]
        if s_name_lower == "meeting session" or is_full_band_req:
            candidate_rooms = sorted(available_rooms, key=lambda r: r["base_capacity"], reverse=True)
            if candidate_rooms and booking.participant_count > candidate_rooms[0]["base_capacity"]:
                candidate_rooms = [candidate_rooms[0]]
            else:
                candidate_rooms = [r for r in candidate_rooms if r["base_capacity"] >= booking.participant_count]
        else:
            candidate_rooms = [r for r in candidate_rooms if r["base_capacity"] >= booking.participant_count]

        if not candidate_rooms:
            if not available_rooms:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="No rooms are available for the requested time slot.",
                )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"No available rooms can accommodate {booking.participant_count} participants for this session mode.",
            )

        s_name_lower = session_row["name"].lower()
        is_bypassed = s_name_lower == "meeting session" or (s_name_lower == "session a" and p_mode_lower in ["full band rehearsal", "band rehearsal"])
        session_rules = SessionTypeRules(**dict(session_row))

        chosen_evaluation = None
        best_warning_count = None

        for room_cand in candidate_rooms:
            room_profile = RoomAcousticProfile(**room_cand)
            if is_bypassed:
                assigned_room = room_cand
                chosen_evaluation = AcousticEvaluation(
                    compatible=True,
                    total_decibels=35.0,
                    effective_decibels=35.0,
                    max_allowed_decibels=float(room_profile.max_decibel_threshold),
                    echo_factor=room_profile.echo_factor,
                    is_strict_lockdown=session_rules.is_strict_lockdown,
                    frequency_band_distribution={},
                    frequency_collisions=[],
                    warnings=[],
                    rejection_reasons=[],
                )
                break
            else:
                eval_result = evaluate_acoustic_compatibility(
                    room=room_profile,
                    instruments=instrument_profiles,
                    session_type=session_rules,
                )
                # Warning-only policy: pick the first room with zero warnings,
                # otherwise fall back to the room with the fewest warnings.
                warn_count = len(eval_result.warnings)
                if warn_count == 0:
                    assigned_room = room_cand
                    chosen_evaluation = eval_result
                    break
                if best_warning_count is None or warn_count < best_warning_count:
                    assigned_room = room_cand
                    chosen_evaluation = eval_result
                    best_warning_count = warn_count

    # ---------------------------------------------------------
    # Database Transaction: Insert Booking & Junction Instruments
    # ---------------------------------------------------------
    async with conn.transaction():
        try:
            booking_row = await conn.fetchrow(
                """
                INSERT INTO bookings (
                    user_id, room_id, session_type_id, 
                    booking_date, start_time, end_time, 
                    participant_count, status, practice_mode
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, 'Confirmed', $8)
                RETURNING id, user_id, room_id, session_type_id, booking_date, start_time, end_time, participant_count, status, practice_mode, created_at
                """,
                acting_user_id,
                assigned_room["id"],
                booking.session_type_id,
                booking.booking_date,
                booking.start_time,
                booking.end_time,
                booking.participant_count,
                booking.practice_mode or "Solo Practice",
            )
        except (asyncpg.ExclusionViolationError, asyncpg.UniqueViolationError) as e:
            logger.warning("Room booking collision: %s", e)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"This slot is already booked on {booking.booking_date}. Please choose another time.",
            )

        booking_id = booking_row["id"]

        # Merge duplicate instrument_ids before inserting to avoid composite PK violation
        if booking.instruments:
            merged_qty: Dict[int, int] = {}
            for item in booking.instruments:
                merged_qty[item.instrument_id] = merged_qty.get(item.instrument_id, 0) + item.quantity
            records = [(booking_id, inst_id, qty) for inst_id, qty in merged_qty.items()]
            await conn.executemany(
                """
                INSERT INTO booking_instruments (booking_id, instrument_id, quantity)
                VALUES ($1, $2, $3)
                """,
                records,
            )

    # ---------------------------------------------------------
    # Redis Real-Time State Update & Celery Dispatch
    # ---------------------------------------------------------
    if booking.booking_date == campus_today():
        await NowPlayingCache.set_room_active(
            room_id=assigned_room["id"],
            state_data={
                "booking_id": booking_id,
                "room_id": assigned_room["id"],
                "room_name": assigned_room["name"],
                "session_type": session_row["name"],
                "practice_mode": booking.practice_mode or "Solo Practice",
                "user_name": user_row["name"],
                "start_time": str(booking.start_time),
                "end_time": str(booking.end_time),
                "participant_count": booking.participant_count,
            },
        )

    # Trigger async notification task
    evaluation_effective_db = chosen_evaluation.effective_decibels if chosen_evaluation else 35.0
    try:
        await conn.execute(
            """
            INSERT INTO notifications (user_id, booking_id, title, message, type, channel, action_type)
            VALUES ($1, $2, $3, $4, 'success', 'IN_APP', 'none')
            """,
            acting_user_id,
            booking_id,
            "🎸 BOOKING CONFIRMED",
            f"Your {session_row['name']} booking on {booking.booking_date} ({str(booking.start_time)[:5]}–{str(booking.end_time)[:5]}) is locked in!",
        )
    except Exception as notif_err:
        logger.warning("Could not persist confirmation notification: %s", notif_err)

    try:
        notifier.send_booking_confirmation.delay(
            booking_id=booking_id,
            user_name=user_row["name"],
            user_email=user_row["email"],
            room_name=assigned_room["name"],
            booking_date=str(booking.booking_date),
            start_time=str(booking.start_time),
            end_time=str(booking.end_time),
            effective_decibels=evaluation_effective_db,
            push_token=user_row.get("push_token"),
        )
    except Exception as e:
        logger.warning("Celery dispatch unavailable (running synchronous notification mock): %s", e)
        notifier.send_booking_confirmation(
            booking_id=booking_id,
            user_name=user_row["name"],
            user_email=user_row["email"],
            room_name=assigned_room["name"],
            booking_date=str(booking.booking_date),
            start_time=str(booking.start_time),
            end_time=str(booking.end_time),
            effective_decibels=evaluation_effective_db,
            push_token=user_row.get("push_token"),
        )

    # Best-effort automatic Google Calendar sync for booking owner
    cal_event_id = await sync_booking_created(
        conn=conn,
        user_id=acting_user_id,
        booking_id=booking_id,
        session_name=session_row["name"],
        room_name=assigned_room["name"],
        booking_date=booking_row["booking_date"],
        start_time=booking_row["start_time"],
        end_time=booking_row["end_time"],
        practice_mode=booking_row["practice_mode"],
        participant_count=booking_row["participant_count"],
    )

    return BookingOut(
        id=booking_id,
        user_id=booking_row["user_id"],
        user_name=user_row["name"],
        room_id=assigned_room["id"],
        assigned_room_id=assigned_room["id"],
        room_name=assigned_room["name"],
        session_type_id=booking_row["session_type_id"],
        session_name=session_row["name"],
        booking_date=booking_row["booking_date"],
        start_time=booking_row["start_time"],
        end_time=booking_row["end_time"],
        practice_mode=booking_row["practice_mode"],
        participant_count=booking_row["participant_count"],
        status=booking_row["status"],
        created_at=booking_row["created_at"],
        instruments=[p.model_dump() for p in instrument_profiles],
        acoustic_warnings=chosen_evaluation.warnings if chosen_evaluation else [],
        google_calendar_event_id=cal_event_id,
    )


@app.get("/api/bookings", response_model=List[BookingOut], tags=["Bookings"])
async def list_bookings(
    booking_date: Optional[date] = None,
    user_id: Optional[int] = None,
    room_id: Optional[int] = None,
    conn=Depends(get_db),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Lists bookings. Members only view their own; admins/leads may filter across users."""
    is_privileged = (current_user.get("role") or "member") in {"admin", "lead"}
    effective_user_id = user_id if is_privileged else current_user["id"]

    query = """
        SELECT 
            b.id, b.user_id, u.name AS user_name,
            b.room_id, r.name AS room_name,
            b.session_type_id, s.name AS session_name,
            b.booking_date, b.start_time, b.end_time,
            b.participant_count, b.status, b.created_at,
            b.practice_mode, b.google_calendar_event_id
        FROM bookings b
        JOIN users u ON b.user_id = u.id
        JOIN rooms r ON b.room_id = r.id
        JOIN session_types s ON b.session_type_id = s.id
        WHERE ($1::date IS NULL OR b.booking_date = $1)
          AND ($2::int IS NULL OR b.user_id = $2)
          AND ($3::int IS NULL OR b.room_id = $3)
        ORDER BY b.booking_date DESC, b.start_time DESC
    """
    rows = await conn.fetch(query, booking_date, effective_user_id, room_id)
    return [BookingOut(**dict(r), assigned_room_id=r["room_id"], instruments=[]) for r in rows]


@app.post("/api/bookings/{booking_id}/cancel", tags=["Bookings"])
async def cancel_booking(
    booking_id: int,
    conn=Depends(get_db),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Cancels a booking (owner or admin/lead only) and clears active live room state in Redis."""
    booking = await conn.fetchrow(
        """
        SELECT b.id, b.user_id, b.room_id, b.booking_date, b.start_time, b.end_time, b.status,
               b.google_calendar_event_id,
               u.name AS user_name, u.email AS user_email, u.push_token AS push_token,
               s.name AS session_name, r.name AS room_name
        FROM bookings b
        JOIN users u ON b.user_id = u.id
        JOIN rooms r ON b.room_id = r.id
        JOIN session_types s ON b.session_type_id = s.id
        WHERE b.id = $1
        """,
        booking_id,
    )
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    is_privileged = (current_user.get("role") or "member") in {"admin", "lead"}
    if booking["user_id"] != current_user["id"] and not is_privileged:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only cancel your own bookings.",
        )

    if booking["status"] == "Cancelled":
        return {"message": "Booking is already cancelled."}

    await conn.execute("UPDATE bookings SET status = 'Cancelled' WHERE id = $1", booking_id)

    # Clear active state in Redis
    await NowPlayingCache.clear_room(booking["room_id"])

    # Best-effort delete synced Google Calendar event
    if booking["google_calendar_event_id"]:
        await sync_booking_deleted(conn, booking["user_id"], booking_id, booking["google_calendar_event_id"])

    # Record cancellation in notifications table
    try:
        await conn.execute(
            """
            INSERT INTO notifications (user_id, booking_id, title, message, type, channel, action_type)
            VALUES ($1, $2, $3, $4, 'alert', 'IN_APP', 'none')
            """,
            booking["user_id"],
            booking_id,
            "🛑 RESERVATION CANCELLED",
            f"Your {booking['session_name']} booking #{booking_id} on {booking['booking_date']} ({str(booking['start_time'])[:5]}–{str(booking['end_time'])[:5]}) has been cancelled.",
        )
    except Exception as notif_err:
        logger.warning("Could not persist cancellation notification: %s", notif_err)

    # Dispatch cancellation notification
    try:
        notifier.send_cancellation_alert.delay(
            booking_id=booking_id,
            user_name=booking["user_name"],
            user_email=booking["user_email"],
            room_name=booking["room_name"],
            booking_date=str(booking["booking_date"]),
            start_time=str(booking["start_time"]),
            push_token=booking["push_token"],
        )
    except Exception as e:
        logger.warning("Celery dispatch unavailable (running synchronous notification mock): %s", e)
        notifier.send_cancellation_alert(
            booking_id=booking_id,
            user_name=booking["user_name"],
            user_email=booking["user_email"],
            room_name=booking["room_name"],
            booking_date=str(booking["booking_date"]),
            start_time=str(booking["start_time"]),
            push_token=booking["push_token"],
        )

    return {
        "status": "success",
        "message": f"Booking #{booking_id} cancelled successfully. The room slot is now available for rebooking.",
    }


# ---------------------------------------------------------
# Notifications API & 15-Minute Expiry Warning (Rebook / Vacate)
# ---------------------------------------------------------

@app.get("/api/notifications", tags=["Notifications"])
async def get_user_notifications(
    user_id: Optional[int] = None,
    conn=Depends(get_db),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Retrieves recent notification history and unread count for the authenticated user."""
    is_privileged = (current_user.get("role") or "member") in {"admin", "lead"}
    target_user_id = user_id if (is_privileged and user_id is not None) else current_user["id"]

    rows = await conn.fetch(
        """
        SELECT id, user_id, booking_id, title, message, type, channel, action_type, is_read, created_at
        FROM notifications
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 50
        """,
        target_user_id,
    )
    unread_count = await conn.fetchval(
        "SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND is_read = FALSE",
        target_user_id,
    )
    return {
        "notifications": [
            {
                "id": r["id"],
                "user_id": r["user_id"],
                "booking_id": r["booking_id"],
                "title": r["title"],
                "message": r["message"],
                "type": r["type"],
                "channel": r["channel"],
                "action_type": r["action_type"],
                "is_read": r["is_read"],
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
            }
            for r in rows
        ],
        "unread_count": unread_count or 0,
    }


@app.patch("/api/notifications/{id}/read", tags=["Notifications"])
async def mark_notification_read(
    id: int,
    conn=Depends(get_db),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Marks a single notification owned by the authenticated user as read."""
    updated = await conn.fetchval(
        "UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2 RETURNING id",
        id,
        current_user["id"],
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="Notification not found.")
    return {"status": "success", "id": id}


@app.post("/api/notifications/mark-all-read", tags=["Notifications"])
async def mark_all_notifications_read(
    user_id: Optional[int] = None,
    conn=Depends(get_db),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Marks all notifications for the authenticated user as read."""
    target_user_id = current_user["id"]
    await conn.execute("UPDATE notifications SET is_read = TRUE WHERE user_id = $1", target_user_id)
    return {"status": "success", "user_id": target_user_id}


@app.get("/api/notifications/active-expiry-check", tags=["Notifications"])
async def check_active_session_expiry(
    user_id: Optional[int] = None,
    conn=Depends(get_db),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Checks if the authenticated user currently has:
    1) A session that just completed within the last 10 minutes (4-loop chime: SESSION IS NOW OVER)
    2) An active confirmed booking ending in <= 15 minutes today (3-loop chime: REBOOK OR VACATE)
    """
    target_user_id = current_user["id"]
    # 1. Check for just-completed session
    ended_row = await conn.fetchrow(
        """
        SELECT b.id, b.booking_date, b.start_time, b.end_time,
               r.name as room_name, st.name as session_name
        FROM bookings b
        JOIN rooms r ON b.room_id = r.id
        JOIN session_types st ON b.session_type_id = st.id
        WHERE b.user_id = $1
          AND b.status = 'Confirmed'
          AND b.booking_date = (now() AT TIME ZONE 'Asia/Kolkata')::date
          AND (now() AT TIME ZONE 'Asia/Kolkata') >= (b.booking_date + b.end_time)
          AND ((now() AT TIME ZONE 'Asia/Kolkata') - (b.booking_date + b.end_time)) <= INTERVAL '10 minutes'
        ORDER BY b.end_time DESC
        LIMIT 1
        """,
        target_user_id,
    )
    if ended_row:
        end_time_str = str(ended_row["end_time"])[:5]
        return {
            "has_ended_session": True,
            "has_expiring_session": False,
            "booking_id": ended_row["id"],
            "room_name": ended_row["room_name"],
            "session_name": ended_row["session_name"],
            "end_time": end_time_str,
            "title": "🛑 SESSION IS NOW OVER // PLEASE VACATE",
            "message": (
                f"Your {ended_row['session_name']} slot ended at {end_time_str}. "
                "The session is now officially over. Please pack up all instruments and vacate the room for the next band."
            ),
            "action_type": "session_over",
            "sound_loops": 4,
        }

    # 2. Check for expiring session (<= 15 minutes remaining)
    row = await conn.fetchrow(
        """
        SELECT b.id, b.booking_date, b.start_time, b.end_time,
               r.name as room_name, st.name as session_name
        FROM bookings b
        JOIN rooms r ON b.room_id = r.id
        JOIN session_types st ON b.session_type_id = st.id
        WHERE b.user_id = $1
          AND b.status = 'Confirmed'
          AND b.booking_date = (now() AT TIME ZONE 'Asia/Kolkata')::date
          AND (b.booking_date + b.end_time) > (now() AT TIME ZONE 'Asia/Kolkata')
          AND ((b.booking_date + b.end_time) - (now() AT TIME ZONE 'Asia/Kolkata')) <= INTERVAL '15 minutes'
        ORDER BY b.end_time ASC
        LIMIT 1
        """,
        target_user_id,
    )
    if not row:
        return {"has_expiring_session": False, "has_ended_session": False}

    end_time_str = str(row["end_time"])[:5]
    return {
        "has_ended_session": False,
        "has_expiring_session": True,
        "booking_id": row["id"],
        "room_name": row["room_name"],
        "session_name": row["session_name"],
        "end_time": end_time_str,
        "title": "⚠️ 15 MINS REMAINING // REBOOK OR VACATE",
        "message": (
            f"Your {row['session_name']} slot ends at {end_time_str}. "
            "Please either rebook an available upcoming slot or prepare to vacate the room."
        ),
        "action_type": "rebook_or_vacate",
        "sound_loops": 3,
    }


@app.post("/api/notifications/simulate-expiry-warning", tags=["Notifications"])
async def simulate_expiry_warning(
    user_id: Optional[int] = None,
    conn=Depends(get_db),
    current_user: Dict[str, Any] = Depends(require_super_admin),
):
    """Dev/admin-only endpoint to simulate a 15-minute slot expiry warning."""
    if IS_PRODUCTION:
        raise HTTPException(status_code=404, detail="Not found")
    target_user_id = user_id if user_id is not None else current_user["id"]
    user = await conn.fetchrow("SELECT id, name, email, push_token FROM users WHERE id = $1", target_user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    latest_booking = await conn.fetchrow(
        """
        SELECT b.id, b.booking_date, b.start_time, b.end_time, r.name as room_name
        FROM bookings b
        JOIN rooms r ON b.room_id = r.id
        WHERE b.user_id = $1 AND b.status = 'Confirmed'
        ORDER BY b.booking_date DESC, b.start_time DESC
        LIMIT 1
        """,
        target_user_id,
    )

    booking_id = latest_booking["id"] if latest_booking else 999
    room_name = latest_booking["room_name"] if latest_booking else "Room // 01 (Soundproof)"
    end_time = str(latest_booking["end_time"])[:5] if latest_booking else "19:00"
    booking_date = str(latest_booking["booking_date"]) if latest_booking else "TODAY"

    title = "⚠️ 15 MINS REMAINING // REBOOK OR VACATE"
    message = (
        f"Your rehearsal slot in {room_name} ends at {end_time}. "
        "Please either rebook an available upcoming slot or prepare to vacate the room."
    )

    row_id = await conn.fetchval(
        """
        INSERT INTO notifications (user_id, booking_id, title, message, type, channel, action_type)
        VALUES ($1, $2, $3, $4, 'warning', 'IN_APP', 'rebook_or_vacate')
        RETURNING id
        """,
        target_user_id,
        booking_id,
        title,
        message,
    )

    try:
        notifier.send_session_expiry_warning.delay(
            booking_id=booking_id,
            user_name=user["name"],
            user_email=user["email"],
            room_name=room_name,
            booking_date=booking_date,
            end_time=end_time,
            push_token=user["push_token"],
        )
    except Exception as e:
        logger.warning("Celery dispatch unavailable (running synchronous mock): %s", e)
        notifier.send_session_expiry_warning(
            booking_id=booking_id,
            user_name=user["name"],
            user_email=user["email"],
            room_name=room_name,
            booking_date=booking_date,
            end_time=end_time,
            push_token=user["push_token"],
        )

    return {
        "status": "success",
        "notification_id": row_id,
        "title": title,
        "message": message,
        "action_type": "rebook_or_vacate",
        "sound_loops": 3,
        "end_time": end_time,
        "room_name": room_name,
    }


@app.post("/api/notifications/simulate-session-over", tags=["Notifications"])
async def simulate_session_over(
    user_id: Optional[int] = None,
    conn=Depends(get_db),
    current_user: Dict[str, Any] = Depends(require_super_admin),
):
    """Dev/admin-only endpoint to simulate the session-over alert."""
    if IS_PRODUCTION:
        raise HTTPException(status_code=404, detail="Not found")
    target_user_id = user_id if user_id is not None else current_user["id"]
    user = await conn.fetchrow("SELECT id, name, email, push_token FROM users WHERE id = $1", target_user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    latest_booking = await conn.fetchrow(
        """
        SELECT b.id, b.booking_date, b.start_time, b.end_time, r.name as room_name
        FROM bookings b
        JOIN rooms r ON b.room_id = r.id
        WHERE b.user_id = $1 AND b.status = 'Confirmed'
        ORDER BY b.booking_date DESC, b.start_time DESC
        LIMIT 1
        """,
        target_user_id,
    )

    booking_id = latest_booking["id"] if latest_booking else 999
    room_name = latest_booking["room_name"] if latest_booking else "Room // 01 (Soundproof)"
    end_time = str(latest_booking["end_time"])[:5] if latest_booking else "19:00"
    booking_date = str(latest_booking["booking_date"]) if latest_booking else "TODAY"

    title = "🛑 SESSION IS NOW OVER // PLEASE VACATE"
    message = (
        f"Your 1-hour rehearsal session in {room_name} has officially ended. "
        "Please pack up all instruments and vacate the room for the next band."
    )

    row_id = await conn.fetchval(
        """
        INSERT INTO notifications (user_id, booking_id, title, message, type, channel, action_type)
        VALUES ($1, $2, $3, $4, 'alert', 'IN_APP', 'session_over')
        RETURNING id
        """,
        target_user_id,
        booking_id,
        title,
        message,
    )

    try:
        notifier.send_session_over_alert.delay(
            booking_id=booking_id,
            user_name=user["name"],
            user_email=user["email"],
            room_name=room_name,
            booking_date=booking_date,
            end_time=end_time,
            push_token=user["push_token"],
        )
    except Exception as e:
        logger.warning("Celery dispatch unavailable (running synchronous mock): %s", e)
        notifier.send_session_over_alert(
            booking_id=booking_id,
            user_name=user["name"],
            user_email=user["email"],
            room_name=room_name,
            booking_date=booking_date,
            end_time=end_time,
            push_token=user["push_token"],
        )

    return {
        "status": "success",
        "notification_id": row_id,
        "title": title,
        "message": message,
        "action_type": "session_over",
        "sound_loops": 4,
        "end_time": end_time,
        "room_name": room_name,
    }


# ---------------------------------------------------------
# Redis 'Now Playing' Live Dashboard
# ---------------------------------------------------------

@app.get("/api/dashboard/now-playing", tags=["Dashboard"])
async def get_now_playing_dashboard():
    """
    Returns real-time occupancy, active noise levels, and telemetry
    for all rooms currently running live sessions from Redis.
    """
    active_rooms = await NowPlayingCache.get_all_active_rooms()
    return {
        "timestamp": datetime.utcnow().isoformat(),
        "active_rooms_count": len(active_rooms),
        "rooms": active_rooms,
    }
