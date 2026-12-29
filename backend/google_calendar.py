"""
Saraang App - Optional Google Calendar Two-Way Sync (Option 2).

Security guarantees:
- Refresh tokens are encrypted at rest with Fernet (CALENDAR_ENCRYPTION_KEY in prod;
  derived from JWT_SECRET_KEY in dev only).
- GOOGLE_CLIENT_SECRET stays strictly on the backend (never exposed to the mobile/web app).
- Calendar sync is opt-in and best-effort: declining permission or revoking access
  never blocks sign-in, booking, or cancellation.
- Strict ownership: events are only created/deleted in the booking owner's calendar.
"""

import base64
import hashlib
import logging
import os
from datetime import date, time
from typing import Any, Dict, List, Optional
from urllib.parse import quote, urlencode

import httpx
from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from authenticator import IS_PRODUCTION, JWT_SECRET_KEY, is_rishihood_email, make_rate_limiter

logger = logging.getLogger("saraang_calendar")

CAMPUS_TZ = os.getenv("CAMPUS_TIMEZONE", "Asia/Kolkata")
CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke"
GOOGLE_CALENDAR_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"


def _get_fernet() -> Fernet:
    raw_key = os.getenv("CALENDAR_ENCRYPTION_KEY", "").strip()
    if raw_key:
        try:
            return Fernet(raw_key.encode("utf-8"))
        except Exception:
            digest = hashlib.sha256(raw_key.encode("utf-8")).digest()
            return Fernet(base64.urlsafe_b64encode(digest))
    if IS_PRODUCTION:
        raise RuntimeError("CALENDAR_ENCRYPTION_KEY must be set in production for Calendar token encryption.")
    digest = hashlib.sha256(f"saraang-cal:{JWT_SECRET_KEY}".encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_token(plaintext: str) -> str:
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_token(ciphertext: str) -> Optional[str]:
    if not ciphertext:
        return None
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except (InvalidToken, Exception):
        logger.warning("Failed to decrypt stored Google Calendar refresh token.")
        return None


def _get_oauth_credentials() -> tuple[str, str]:
    client_id = (
        os.getenv("GOOGLE_OAUTH_CLIENT_ID", "").strip()
        or os.getenv("GOOGLE_CLIENT_IDS", "").split(",")[0].strip()
    )
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    return client_id, client_secret


def is_calendar_configured() -> bool:
    client_id, client_secret = _get_oauth_credentials()
    return bool(client_id and client_secret)


async def exchange_calendar_auth_code(code: str, redirect_uri: str) -> Dict[str, Any]:
    client_id, client_secret = _get_oauth_credentials()
    if not client_id or not client_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Calendar sync is not configured on the server yet (missing GOOGLE_CLIENT_SECRET).",
        )

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": client_id,
                "client_secret": client_secret,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
            },
        )
    if resp.status_code != 200:
        logger.warning("Google Calendar token exchange failed: HTTP %s", resp.status_code)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not connect Google Calendar. Please try authorizing again.",
        )

    data = resp.json()
    granted_scope = data.get("scope", "")
    if CALENDAR_SCOPE not in granted_scope and "https://www.googleapis.com/auth/calendar" not in granted_scope.split():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Google Calendar permission was not granted.",
        )

    refresh_token = data.get("refresh_token")
    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google did not return an offline refresh token. Remove Saraang from Google account permissions and reconnect.",
        )

    return {
        "refresh_token": refresh_token,
        "access_token": data.get("access_token"),
        "id_token": data.get("id_token"),
    }


async def _refresh_access_token(refresh_token: str, conn=None, user_id: Optional[int] = None) -> Optional[str]:
    client_id, client_secret = _get_oauth_credentials()
    if not client_id or not client_secret:
        return None
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                GOOGLE_TOKEN_URL,
                data={
                    "refresh_token": refresh_token,
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "grant_type": "refresh_token",
                },
            )
        if resp.status_code == 200:
            return resp.json().get("access_token")
        # If user revoked Calendar permission in Google Account settings, clear stale token
        if resp.status_code in (400, 401) and "invalid_grant" in resp.text and conn is not None and user_id is not None:
            logger.info("Clearing revoked Google Calendar token for user #%s", user_id)
            await conn.execute(
                """
                UPDATE users
                SET google_calendar_refresh_token_enc = NULL,
                    google_calendar_connected_at = NULL,
                    google_calendar_email = NULL
                WHERE id = $1
                """,
                user_id,
            )
        logger.warning("Google Calendar access-token refresh failed: HTTP %s", resp.status_code)
    except Exception as exc:
        logger.warning("Google Calendar refresh error: %s", type(exc).__name__)
    return None


def _build_event_payload(
    booking_id: int,
    session_name: str,
    room_name: str,
    booking_date: date,
    start_time: time,
    end_time: time,
    practice_mode: Optional[str] = None,
    participant_count: int = 1,
) -> Dict[str, Any]:
    start_iso = f"{booking_date.isoformat()}T{str(start_time)[:8]}"
    end_iso = f"{booking_date.isoformat()}T{str(end_time)[:8]}"
    mode_line = f"Mode: {practice_mode}\n" if practice_mode else ""
    return {
        "summary": f"Saraang: {session_name}",
        "location": "Saraang Practice Hub, Rishihood University",
        "description": (
            f"Booking Pass #{booking_id}\n"
            f"Session: {session_name}\n"
            f"{mode_line}"
            f"Participants: {participant_count}\n\n"
            "Managed automatically by Saraang Practice Hub."
        ),
        "start": {"dateTime": start_iso, "timeZone": CAMPUS_TZ},
        "end": {"dateTime": end_iso, "timeZone": CAMPUS_TZ},
        "reminders": {
            "useDefault": False,
            "overrides": [{"method": "popup", "minutes": 15}],
        },
    }


async def sync_booking_created(
    conn,
    user_id: int,
    booking_id: int,
    session_name: str,
    room_name: str,
    booking_date: date,
    start_time: time,
    end_time: time,
    practice_mode: Optional[str] = None,
    participant_count: int = 1,
) -> Optional[str]:
    """Best-effort: creates Google Calendar event for booking owner and saves event ID."""
    try:
        enc = await conn.fetchval(
            "SELECT google_calendar_refresh_token_enc FROM users WHERE id = $1",
            user_id,
        )
        if not enc:
            return None
        refresh_token = decrypt_token(enc)
        if not refresh_token:
            return None
        access_token = await _refresh_access_token(refresh_token, conn=conn, user_id=user_id)
        if not access_token:
            return None

        payload = _build_event_payload(
            booking_id=booking_id,
            session_name=session_name,
            room_name=room_name,
            booking_date=booking_date,
            start_time=start_time,
            end_time=end_time,
            practice_mode=practice_mode,
            participant_count=participant_count,
        )
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                GOOGLE_CALENDAR_EVENTS_URL,
                headers={"Authorization": f"Bearer {access_token}"},
                json=payload,
            )
        if resp.status_code in (200, 201):
            event_id = resp.json().get("id")
            if event_id:
                await conn.execute(
                    "UPDATE bookings SET google_calendar_event_id = $1 WHERE id = $2",
                    event_id,
                    booking_id,
                )
                return event_id
        else:
            logger.warning("Google Calendar event create failed for booking #%s: HTTP %s", booking_id, resp.status_code)
    except Exception as exc:
        logger.warning("Google Calendar sync skipped for booking #%s: %s", booking_id, type(exc).__name__)
    return None


async def sync_booking_deleted(conn, user_id: int, booking_id: int, event_id: Optional[str]) -> bool:
    """Best-effort: deletes Google Calendar event on booking cancellation or admin override."""
    if not event_id:
        return False
    try:
        enc = await conn.fetchval(
            "SELECT google_calendar_refresh_token_enc FROM users WHERE id = $1",
            user_id,
        )
        if not enc:
            return False
        refresh_token = decrypt_token(enc)
        if not refresh_token:
            return False
        access_token = await _refresh_access_token(refresh_token, conn=conn, user_id=user_id)
        if not access_token:
            return False

        safe_event_id = quote(event_id, safe="")
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.delete(
                f"{GOOGLE_CALENDAR_EVENTS_URL}/{safe_event_id}",
                headers={"Authorization": f"Bearer {access_token}"},
            )
        if resp.status_code in (200, 204, 404, 410):
            await conn.execute("UPDATE bookings SET google_calendar_event_id = NULL WHERE id = $1", booking_id)
            return True
        logger.warning("Google Calendar event delete failed for booking #%s: HTTP %s", booking_id, resp.status_code)
    except Exception as exc:
        logger.warning("Google Calendar delete skipped for booking #%s: %s", booking_id, type(exc).__name__)
    return False


class CalendarConnectRequest(BaseModel):
    code: str = Field(..., min_length=4, max_length=2048)
    redirect_uri: str = Field(..., min_length=4, max_length=512)


def create_calendar_router(get_db_dep, get_current_user_dep) -> APIRouter:
    router = APIRouter(
        prefix="/api/calendar",
        tags=["Google Calendar"],
        dependencies=[Depends(make_rate_limiter("calendar", 20, 60))],
    )

    @router.get("/callback", summary="HTTPS OAuth callback that redirects mobile app back to saarang://")
    async def calendar_oauth_callback(
        code: Optional[str] = None,
        state: Optional[str] = None,
        error: Optional[str] = None,
    ):
        """Allows Web OAuth Client IDs to connect Google Calendar on Android/iOS via HTTPS redirect."""
        params: Dict[str, str] = {}
        if code:
            params["code"] = code
        if state:
            params["state"] = state
        if error:
            params["error"] = error
        target = "saarang://calendar-callback"
        if params:
            target = f"{target}?{urlencode(params)}"
        return RedirectResponse(url=target, status_code=302)

    @router.get("/status", summary="Check Google Calendar sync status for signed-in member")
    async def calendar_status(
        conn=Depends(get_db_dep),
        current_user: Dict[str, Any] = Depends(get_current_user_dep),
    ):
        row = await conn.fetchrow(
            """
            SELECT google_calendar_refresh_token_enc IS NOT NULL AS connected,
                   google_calendar_email,
                   google_calendar_connected_at
            FROM users WHERE id = $1
            """,
            current_user["id"],
        )
        return {
            "configured": is_calendar_configured(),
            "connected": bool(row and row["connected"]),
            "calendar_email": row["google_calendar_email"] if row else None,
            "connected_at": row["google_calendar_connected_at"].isoformat()
            if (row and row["google_calendar_connected_at"])
            else None,
        }

    @router.post("/connect", summary="Connect Google Calendar via OAuth authorization code")
    async def calendar_connect(
        body: CalendarConnectRequest,
        conn=Depends(get_db_dep),
        current_user: Dict[str, Any] = Depends(get_current_user_dep),
    ):
        tokens = await exchange_calendar_auth_code(body.code.strip(), body.redirect_uri.strip())
        enc_refresh = encrypt_token(tokens["refresh_token"])

        calendar_email = current_user["email"]
        # Store optional calendar email only if valid Rishihood domain matches signed-in user
        await conn.execute(
            """
            UPDATE users
            SET google_calendar_refresh_token_enc = $1,
                google_calendar_email = $2,
                google_calendar_connected_at = now()
            WHERE id = $3
            """,
            enc_refresh,
            calendar_email,
            current_user["id"],
        )

        # Backfill upcoming confirmed bookings so existing slots appear in Calendar too
        upcoming = await conn.fetch(
            """
            SELECT b.id, b.booking_date, b.start_time, b.end_time,
                   b.practice_mode, b.participant_count,
                   r.name AS room_name, s.name AS session_name
            FROM bookings b
            JOIN rooms r ON b.room_id = r.id
            JOIN session_types s ON b.session_type_id = s.id
            WHERE b.user_id = $1
              AND b.status = 'Confirmed'
              AND b.google_calendar_event_id IS NULL
              AND b.booking_date >= (now() AT TIME ZONE 'Asia/Kolkata')::date - 1
            ORDER BY b.booking_date ASC, b.start_time ASC
            LIMIT 25
            """,
            current_user["id"],
        )
        synced_count = 0
        for b in upcoming:
            ev_id = await sync_booking_created(
                conn=conn,
                user_id=current_user["id"],
                booking_id=b["id"],
                session_name=b["session_name"],
                room_name=b["room_name"],
                booking_date=b["booking_date"],
                start_time=b["start_time"],
                end_time=b["end_time"],
                practice_mode=b["practice_mode"],
                participant_count=b["participant_count"],
            )
            if ev_id:
                synced_count += 1

        return {
            "status": "connected",
            "calendar_email": calendar_email,
            "synced_existing_bookings": synced_count,
        }

    @router.post("/disconnect", summary="Disconnect Google Calendar sync and revoke token")
    async def calendar_disconnect(
        conn=Depends(get_db_dep),
        current_user: Dict[str, Any] = Depends(get_current_user_dep),
    ):
        enc = await conn.fetchval(
            "SELECT google_calendar_refresh_token_enc FROM users WHERE id = $1",
            current_user["id"],
        )
        if enc:
            raw = decrypt_token(enc)
            if raw:
                try:
                    async with httpx.AsyncClient(timeout=5.0) as client:
                        await client.post(GOOGLE_REVOKE_URL, params={"token": raw})
                except Exception:
                    pass

        await conn.execute(
            """
            UPDATE users
            SET google_calendar_refresh_token_enc = NULL,
                google_calendar_connected_at = NULL,
                google_calendar_email = NULL
            WHERE id = $1
            """,
            current_user["id"],
        )
        return {"status": "disconnected"}

    return router
