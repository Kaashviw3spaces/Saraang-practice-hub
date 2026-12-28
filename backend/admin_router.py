"""
Saraang App - Hardened Admin & Club Operations Router (Milestone 3).

Security guarantees:
- All endpoints require verified lead/admin Bearer token + Redis rate limiting.
- Strict role hierarchy:
  - `admin` only: member role changes, suspension, room edits, and audit log reads.
  - `lead` + `admin`: list/override-cancel non-admin bookings and manage blackouts.
- Suspending or demoting a user immediately revokes ALL active sessions via Redis.
- Row-locked override-cancel prevents concurrent double-notification/logging.
- Control-character sanitization and SQL LIKE wildcard escaping.
"""

import json
import logging
import re
from datetime import date, datetime, time
from typing import Any, Dict, Optional
from zoneinfo import ZoneInfo

CAMPUS_TZ = "Asia/Kolkata"

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from authenticator import make_rate_limiter, revoke_all_user_sessions
from google_calendar import sync_booking_deleted
from redis_client import NowPlayingCache

logger = logging.getLogger("saraang_admin")

ALLOWED_ROLES = {"member", "lead", "admin"}
_CTRL_CHARS_RE = re.compile(r"[\x00-\x1f\x7f]+")


def _clean_text(value: str, max_len: int = 200) -> str:
    return _CTRL_CHARS_RE.sub(" ", value).strip()[:max_len]


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class BlackoutCreate(BaseModel):
    room_id: Optional[int] = None  # None blocks ALL rooms
    blackout_date: date
    start_time: time
    end_time: time
    reason: str = Field(..., min_length=2, max_length=200)


class AdminCancelRequest(BaseModel):
    reason: Optional[str] = Field(None, max_length=200)


class MemberUpdateRequest(BaseModel):
    role: Optional[str] = None
    is_active: Optional[bool] = None


class RoomAcousticUpdateRequest(BaseModel):
    max_decibel_threshold: Optional[int] = Field(None, ge=40, le=140)
    echo_factor: Optional[float] = Field(None, ge=0.05, le=3.0)


async def record_audit(
    conn,
    actor: Dict[str, Any],
    action: str,
    target_type: Optional[str] = None,
    target_id: Optional[int] = None,
    details: Optional[Dict[str, Any]] = None,
) -> None:
    try:
        await conn.execute(
            """
            INSERT INTO audit_logs (actor_id, actor_email, action, target_type, target_id, details)
            VALUES ($1, $2, $3, $4, $5, $6::jsonb)
            """,
            actor.get("id"),
            actor.get("email"),
            action,
            target_type,
            target_id,
            json.dumps(details or {}),
        )
    except Exception as exc:
        logger.warning("Failed to record audit log %s: %s", action, exc)


def create_admin_router(get_db_dep, require_lead_dep, require_super_admin_dep) -> APIRouter:
    router = APIRouter(
        prefix="/api/admin",
        tags=["Admin & Operations"],
        dependencies=[Depends(make_rate_limiter("admin", 60, 60))],
    )

    # -------------------------------------------------------------------------
    # All Bookings & Override Cancel
    # -------------------------------------------------------------------------

    @router.get("/bookings", summary="List all bookings across members (lead/admin)")
    async def list_all_bookings(
        booking_date: Optional[date] = None,
        room_id: Optional[int] = None,
        status_filter: Optional[str] = Query(None, alias="status"),
        limit: int = Query(100, ge=1, le=200),
        conn=Depends(get_db_dep),
        actor: Dict[str, Any] = Depends(require_lead_dep),
    ):
        rows = await conn.fetch(
            """
            SELECT b.id, b.user_id, u.name AS user_name, u.email AS user_email,
                   b.room_id, r.name AS room_name,
                   b.session_type_id, s.name AS session_name,
                   b.booking_date, b.start_time, b.end_time,
                   b.practice_mode, b.participant_count, b.status, b.created_at
            FROM bookings b
            JOIN users u ON b.user_id = u.id
            JOIN rooms r ON b.room_id = r.id
            JOIN session_types s ON b.session_type_id = s.id
            WHERE ($1::date IS NULL OR b.booking_date = $1)
              AND ($2::int IS NULL OR b.room_id = $2)
              AND ($3::text IS NULL OR lower(b.status) = lower($3))
            ORDER BY b.booking_date DESC, b.start_time DESC
            LIMIT $4
            """,
            booking_date,
            room_id,
            status_filter,
            limit,
        )
        return [
            {
                **dict(r),
                "booking_date": str(r["booking_date"]),
                "start_time": str(r["start_time"]),
                "end_time": str(r["end_time"]),
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
            }
            for r in rows
        ]

    @router.post("/bookings/{booking_id}/cancel", summary="Override-cancel booking (lead/admin)")
    async def override_cancel_booking(
        booking_id: int,
        body: Optional[AdminCancelRequest] = None,
        conn=Depends(get_db_dep),
        actor: Dict[str, Any] = Depends(require_lead_dep),
    ):
        raw_reason = body.reason if body and body.reason else "Cancelled by club admin."
        reason = _clean_text(raw_reason, 200) or "Cancelled by club admin."

        async with conn.transaction():
            booking = await conn.fetchrow(
                """
                SELECT b.id, b.user_id, b.room_id, b.booking_date, b.start_time, b.end_time, b.status,
                       b.google_calendar_event_id,
                       s.name AS session_name, u.role AS owner_role
                FROM bookings b
                JOIN session_types s ON b.session_type_id = s.id
                JOIN users u ON b.user_id = u.id
                WHERE b.id = $1
                FOR UPDATE OF b
                """,
                booking_id,
            )
            if not booking:
                raise HTTPException(status_code=404, detail="Booking not found.")
            if booking["owner_role"] == "admin" and actor.get("role") != "admin":
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Only an admin can cancel another admin's booking.",
                )
            if booking["status"] == "Cancelled":
                return {"status": "already_cancelled", "message": "Booking is already cancelled."}
            if booking["status"] == "Completed":
                raise HTTPException(status_code=400, detail="Completed bookings cannot be cancelled.")

            await conn.execute("UPDATE bookings SET status = 'Cancelled' WHERE id = $1", booking_id)

        await NowPlayingCache.clear_room(booking["room_id"])

        if booking["google_calendar_event_id"]:
            await sync_booking_deleted(conn, booking["user_id"], booking_id, booking["google_calendar_event_id"])

        try:
            await conn.execute(
                """
                INSERT INTO notifications (user_id, booking_id, title, message, type, channel, action_type)
                VALUES ($1, $2, $3, $4, 'alert', 'IN_APP', 'none')
                """,
                booking["user_id"],
                booking_id,
                "RESERVATION CANCELLED BY ADMIN",
                f"Your {booking['session_name']} booking #{booking_id} on {booking['booking_date']} ({str(booking['start_time'])[:5]}–{str(booking['end_time'])[:5]}) was cancelled. Reason: {reason}",
            )
        except Exception as exc:
            logger.warning("Could not notify user on admin cancel: %s", exc)

        await record_audit(
            conn,
            actor,
            "booking.override_cancel",
            "booking",
            booking_id,
            {
                "session_name": booking["session_name"],
                "booking_date": str(booking["booking_date"]),
                "slot": f"{str(booking['start_time'])[:5]}-{str(booking['end_time'])[:5]}",
                "reason": reason,
                "actor_role": actor.get("role", "lead"),
            },
        )
        return {"status": "success", "booking_id": booking_id, "reason": reason}

    # -------------------------------------------------------------------------
    # Room Blackouts (maintenance, exams, events)
    # -------------------------------------------------------------------------

    @router.get("/blackouts", summary="List room blackout windows (lead/admin)")
    async def list_blackouts(
        blackout_date: Optional[date] = None,
        conn=Depends(get_db_dep),
        actor: Dict[str, Any] = Depends(require_lead_dep),
    ):
        rows = await conn.fetch(
            """
            SELECT rb.id, rb.room_id, r.name AS room_name,
                   rb.blackout_date, rb.start_time, rb.end_time,
                   rb.reason, rb.created_by, rb.created_at
            FROM room_blackouts rb
            LEFT JOIN rooms r ON rb.room_id = r.id
            WHERE ($1::date IS NULL OR rb.blackout_date = $1)
            ORDER BY rb.blackout_date DESC, rb.start_time ASC
            LIMIT 200
            """,
            blackout_date,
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
                "created_by": r["created_by"],
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
            }
            for r in rows
        ]

    @router.post("/blackouts", status_code=status.HTTP_201_CREATED, summary="Create blackout window (lead/admin)")
    async def create_blackout(
        body: BlackoutCreate,
        conn=Depends(get_db_dep),
        actor: Dict[str, Any] = Depends(require_lead_dep),
    ):
        clean_reason = _clean_text(body.reason, 200)
        if len(clean_reason) < 2:
            raise HTTPException(status_code=400, detail="Please enter a short blackout reason.")
        if body.blackout_date < datetime.now(ZoneInfo(CAMPUS_TZ)).date():
            raise HTTPException(status_code=400, detail="Cannot create a blackout in the past.")
        if body.end_time <= body.start_time:
            raise HTTPException(status_code=400, detail="end_time must be after start_time.")

        room_name = "All Rooms"
        if body.room_id is not None:
            room_row = await conn.fetchrow("SELECT id, name FROM rooms WHERE id = $1", body.room_id)
            if not room_row:
                raise HTTPException(status_code=404, detail="Room not found.")
            room_name = room_row["name"]

        dup = await conn.fetchval(
            """
            SELECT id FROM room_blackouts
            WHERE room_id IS NOT DISTINCT FROM $1
              AND blackout_date = $2
              AND start_time = $3
              AND end_time = $4
            LIMIT 1
            """,
            body.room_id,
            body.blackout_date,
            body.start_time,
            body.end_time,
        )
        if dup:
            raise HTTPException(status_code=409, detail="An identical blackout window already exists.")

        row = await conn.fetchrow(
            """
            INSERT INTO room_blackouts (room_id, blackout_date, start_time, end_time, reason, created_by)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id, room_id, blackout_date, start_time, end_time, reason, created_by, created_at
            """,
            body.room_id,
            body.blackout_date,
            body.start_time,
            body.end_time,
            clean_reason,
            actor["id"],
        )
        await record_audit(
            conn,
            actor,
            "blackout.create",
            "room_blackout",
            row["id"],
            {
                "room_name": room_name,
                "date": str(body.blackout_date),
                "start_time": str(body.start_time),
                "end_time": str(body.end_time),
                "reason": clean_reason,
            },
        )
        return {
            "id": row["id"],
            "room_id": row["room_id"],
            "room_name": room_name,
            "blackout_date": str(row["blackout_date"]),
            "start_time": str(row["start_time"]),
            "end_time": str(row["end_time"]),
            "reason": row["reason"],
            "created_by": row["created_by"],
            "created_at": row["created_at"].isoformat() if row["created_at"] else None,
        }

    @router.delete("/blackouts/{blackout_id}", summary="Delete blackout window (lead/admin)")
    async def delete_blackout(
        blackout_id: int,
        conn=Depends(get_db_dep),
        actor: Dict[str, Any] = Depends(require_lead_dep),
    ):
        row = await conn.fetchrow(
            "DELETE FROM room_blackouts WHERE id = $1 RETURNING id, room_id, blackout_date, reason",
            blackout_id,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Blackout not found.")
        await record_audit(
            conn,
            actor,
            "blackout.delete",
            "room_blackout",
            blackout_id,
            {"date": str(row["blackout_date"]), "reason": row["reason"]},
        )
        return {"status": "deleted", "id": blackout_id}

    # -------------------------------------------------------------------------
    # Members & Roles
    # -------------------------------------------------------------------------

    @router.get("/members", summary="List club members (lead/admin)")
    async def list_members(
        search: Optional[str] = Query(None, max_length=100),
        conn=Depends(get_db_dep),
        actor: Dict[str, Any] = Depends(require_lead_dep),
    ):
        term = f"%{_escape_like(search.strip())}%" if search and search.strip() else None
        rows = await conn.fetch(
            """
            SELECT id, name, email, primary_instrument, role, is_active, last_login_at, created_at
            FROM users
            WHERE ($1::text IS NULL OR name ILIKE $1 ESCAPE '\\' OR email ILIKE $1 ESCAPE '\\')
            ORDER BY (role = 'admin') DESC, (role = 'lead') DESC, id ASC
            LIMIT 500
            """,
            term,
        )
        return [
            {
                **dict(r),
                "last_login_at": r["last_login_at"].isoformat() if r["last_login_at"] else None,
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
            }
            for r in rows
        ]

    @router.patch("/members/{user_id}", summary="Update member role or active status (admin only)")
    async def update_member(
        user_id: int,
        body: MemberUpdateRequest,
        conn=Depends(get_db_dep),
        actor: Dict[str, Any] = Depends(require_super_admin_dep),
    ):
        if body.role is None and body.is_active is None:
            raise HTTPException(status_code=400, detail="Provide role or is_active to update.")
        if body.role is not None and body.role not in ALLOWED_ROLES:
            raise HTTPException(status_code=400, detail=f"Role must be one of {sorted(ALLOWED_ROLES)}.")

        if user_id == actor["id"]:
            if body.is_active is False:
                raise HTTPException(status_code=400, detail="You cannot suspend your own account.")
            if body.role is not None and body.role != "admin":
                raise HTTPException(status_code=400, detail="You cannot demote your own admin account.")

        target = await conn.fetchrow("SELECT id, email, role, is_active FROM users WHERE id = $1", user_id)
        if not target:
            raise HTTPException(status_code=404, detail="Member not found.")

        updated = await conn.fetchrow(
            """
            UPDATE users
            SET role = COALESCE($1, role),
                is_active = COALESCE($2, is_active)
            WHERE id = $3
            RETURNING id, name, email, role, is_active
            """,
            body.role,
            body.is_active,
            user_id,
        )

        # Immediately invalidate every active access/refresh token on suspend or role downgrade
        if (body.is_active is False) or (body.role is not None and body.role != target["role"]):
            await revoke_all_user_sessions(user_id)

        await record_audit(
            conn,
            actor,
            "member.update",
            "user",
            user_id,
            {
                "email": target["email"],
                "role": f"{target['role']} -> {updated['role']}",
                "is_active": f"{target['is_active']} -> {updated['is_active']}",
            },
        )
        return dict(updated)

    # -------------------------------------------------------------------------
    # Room Acoustic Settings (leaves base_capacity untouched)
    # -------------------------------------------------------------------------

    @router.patch("/rooms/{room_id}", summary="Update room acoustic settings (admin only)")
    async def update_room_acoustics(
        room_id: int,
        body: RoomAcousticUpdateRequest,
        conn=Depends(get_db_dep),
        actor: Dict[str, Any] = Depends(require_super_admin_dep),
    ):
        existing = await conn.fetchrow(
            "SELECT id, name, max_decibel_threshold, echo_factor FROM rooms WHERE id = $1",
            room_id,
        )
        if not existing:
            raise HTTPException(status_code=404, detail="Room not found.")

        updated = await conn.fetchrow(
            """
            UPDATE rooms
            SET max_decibel_threshold = COALESCE($1, max_decibel_threshold),
                echo_factor = COALESCE($2, echo_factor)
            WHERE id = $3
            RETURNING id, name, base_capacity, max_decibel_threshold, echo_factor
            """,
            body.max_decibel_threshold,
            body.echo_factor,
            room_id,
        )
        await record_audit(
            conn,
            actor,
            "room.update_acoustics",
            "room",
            room_id,
            {
                "room_name": existing["name"],
                "max_decibel_threshold": updated["max_decibel_threshold"],
                "echo_factor": float(updated["echo_factor"]),
            },
        )
        return {
            **dict(updated),
            "echo_factor": float(updated["echo_factor"]),
        }

    # -------------------------------------------------------------------------
    # Audit Log (admin-only, read-only)
    # -------------------------------------------------------------------------

    @router.get("/audit-logs", summary="View recent admin/lead actions (admin only)")
    async def list_audit_logs(
        limit: int = Query(100, ge=1, le=200),
        conn=Depends(get_db_dep),
        actor: Dict[str, Any] = Depends(require_super_admin_dep),
    ):
        rows = await conn.fetch(
            """
            SELECT id, actor_id, actor_email, action, target_type, target_id, details, created_at
            FROM audit_logs
            ORDER BY created_at DESC
            LIMIT $1
            """,
            limit,
        )
        return [
            {
                "id": r["id"],
                "actor_id": r["actor_id"],
                "actor_email": r["actor_email"],
                "action": r["action"],
                "target_type": r["target_type"],
                "target_id": r["target_id"],
                "details": json.loads(r["details"]) if isinstance(r["details"], str) else (r["details"] or {}),
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
            }
            for r in rows
        ]

    return router
