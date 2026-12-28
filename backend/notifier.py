"""
Saraang App - Background Notification Worker (Celery & FCM/SMS Tasks)

Handles asynchronous and scheduled user notifications including booking confirmations,
cancellation alerts, acoustic safety warnings, and 15-minute slot expiry warnings (rebook or vacate).
"""

import os
import time
import logging
import asyncio
from typing import Dict, Any, Optional, List
import httpx
from celery import Celery
from celery.schedules import crontab
import asyncpg
import redis

logger = logging.getLogger(__name__)

CAMPUS_TZ = os.getenv("CAMPUS_TIMEZONE", "Asia/Kolkata")
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
_default_host = "postgres" if os.path.exists("/.dockerenv") else "localhost"
POSTGRES_HOST = os.getenv("POSTGRES_HOST", _default_host)
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    f"postgresql://{os.getenv('POSTGRES_USER', 'postgres')}:{os.getenv('POSTGRES_PASSWORD', 'postgres')}@"
    f"{POSTGRES_HOST}:{os.getenv('POSTGRES_PORT', '5432')}/"
    f"{os.getenv('POSTGRES_DB', 'saraang_db')}",
)

# Initialize Celery app
celery_app = Celery(
    "saraang_notifier",
    broker=REDIS_URL,
    backend=REDIS_URL,
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone=CAMPUS_TZ,
    enable_utc=True,
    task_default_queue="notifications",
    worker_prefetch_multiplier=1,
)


def _format_time_12h(time_str: Any) -> str:
    """Formats 'HH:MM[:SS]' into compact 12-hour format, e.g. '19:00:00' -> '7:00 PM'."""
    parts = str(time_str or "").strip().split(":")
    if len(parts) < 2:
        return str(time_str or "")
    try:
        hour = int(parts[0])
        minute = parts[1][:2].zfill(2)
    except ValueError:
        return str(time_str or "")
    suffix = "PM" if hour >= 12 else "AM"
    hour12 = hour % 12 or 12
    return f"{hour12}:{minute} {suffix}"


def _clear_dead_push_tokens(dead_tokens: List[str]) -> None:
    """Clears Expo push tokens reported as DeviceNotRegistered so future sends stay clean."""
    if not dead_tokens:
        return

    async def _clear():
        conn = await asyncpg.connect(DATABASE_URL)
        try:
            await conn.execute(
                "UPDATE users SET push_token = NULL WHERE push_token = ANY($1::text[])",
                dead_tokens,
            )
            logger.info("Cleared %d stale Expo push token(s).", len(dead_tokens))
        finally:
            await conn.close()

    try:
        asyncio.run(_clear())
    except Exception as exc:
        logger.warning("Could not clear dead push tokens: %s", exc)


def send_expo_push(
    tokens: List[str],
    title: str,
    body: str,
    data: Optional[Dict[str, Any]] = None,
    max_retries: int = 2,
) -> List[Dict[str, Any]]:
    """
    Sends push notifications via Expo's Push API with bounded retries
    and automatic cleanup of DeviceNotRegistered tokens.
    """
    valid_tokens = [
        t for t in tokens if t and (t.startswith("ExponentPushToken[") or t.startswith("ExpoPushToken["))
    ]
    if not valid_tokens:
        logger.info("No valid Expo push tokens found among recipients: %s", tokens)
        return []

    messages = [
        {
            "to": token,
            "sound": "default",
            "title": title,
            "body": body,
            "data": data or {},
            "priority": "high",
            "channelId": "rehearsal-reminders",
        }
        for token in valid_tokens
    ]

    last_err: Optional[str] = None
    for attempt in range(max_retries + 1):
        try:
            with httpx.Client(timeout=10.0) as client:
                resp = client.post(
                    "https://exp.host/--/api/v2/push/send",
                    json=messages,
                    headers={
                        "Accept": "application/json",
                        "Accept-Encoding": "gzip, deflate",
                        "Content-Type": "application/json",
                    },
                )
            if resp.status_code >= 500 and attempt < max_retries:
                time.sleep(0.5 * (2 ** attempt))
                continue

            results = resp.json().get("data", []) if resp.status_code < 400 else []
            dead_tokens = [
                valid_tokens[idx]
                for idx, item in enumerate(results)
                if idx < len(valid_tokens)
                and item.get("status") == "error"
                and (item.get("details") or {}).get("error") == "DeviceNotRegistered"
            ]
            if dead_tokens:
                _clear_dead_push_tokens(dead_tokens)

            logger.info("Expo push HTTP %s (sent=%d, dead=%d)", resp.status_code, len(valid_tokens), len(dead_tokens))
            return results
        except Exception as e:
            last_err = str(e)
            if attempt < max_retries:
                time.sleep(0.5 * (2 ** attempt))
                continue
            logger.warning("Failed to dispatch push notification via Expo API: %s", e)

    return [{"status": "error", "message": last_err or "Unknown push error"}]


@celery_app.task(name="notifier.send_booking_confirmation")
def send_booking_confirmation(
    booking_id: int,
    user_name: str,
    user_email: str,
    room_name: str,
    booking_date: str,
    start_time: str,
    end_time: str,
    effective_decibels: float,
    push_token: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Sends booking confirmation notification via Expo push and logs confirmation.
    """
    title = "🎸 BOOKING CONFIRMED"
    body = f"Your reservation on {booking_date} ({_format_time_12h(start_time)}-{_format_time_12h(end_time)}) is locked in!"
    logger.info(
        "🚀 [BOOKING CONFIRMED] Booking #%s for %s (%s). Room: %s on %s from %s to %s. Acoustic Level: %s dB",
        booking_id,
        user_name,
        user_email,
        room_name,
        booking_date,
        start_time,
        end_time,
        effective_decibels,
    )
    if push_token:
        send_expo_push([push_token], title, body, {"booking_id": booking_id, "type": "confirmation"})

    return {
        "status": "delivered",
        "channel": ["FCM_PUSH", "IN_APP"],
        "booking_id": booking_id,
        "recipient": user_email,
        "title": title,
        "message": body,
    }


@celery_app.task(name="notifier.send_cancellation_alert")
def send_cancellation_alert(
    booking_id: int,
    user_name: str,
    user_email: str,
    room_name: str,
    booking_date: str,
    start_time: str,
    push_token: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Dispatches cancellation notification via Expo push and logs cancellation.
    """
    title = "🛑 RESERVATION CANCELLED"
    body = f"Your reservation #{booking_id} on {booking_date} at {_format_time_12h(start_time)} has been cancelled."
    logger.info(
        "🛑 [CANCELLATION ALERT] Booking #%s CANCELLED for %s (%s). Room: %s on %s at %s.",
        booking_id,
        user_name,
        user_email,
        room_name,
        booking_date,
        start_time,
    )
    if push_token:
        send_expo_push([push_token], title, body, {"booking_id": booking_id, "type": "cancellation"})

    return {
        "status": "delivered",
        "channel": ["FCM_PUSH", "IN_APP"],
        "booking_id": booking_id,
        "recipient": user_email,
        "title": title,
        "message": body,
    }


@celery_app.task(name="notifier.send_session_expiry_warning")
def send_session_expiry_warning(
    booking_id: int,
    user_name: str,
    user_email: str,
    room_name: str,
    booking_date: str,
    end_time: str,
    push_token: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Dispatches 15-minute slot expiry warning:
    Alerts the user 15 minutes before their 1-hour slot ends to either rebook or vacate the room.
    """
    title = "⚠️ 15 MINS REMAINING // REBOOK OR VACATE"
    message = (
        f"Your rehearsal slot ends at {_format_time_12h(end_time)}. "
        "Please either rebook an available upcoming slot or prepare to vacate the room."
    )
    logger.info(
        "⏰ [15-MIN EXPIRY WARNING] Booking #%s for %s (%s). Room: %s. Slot ends at: %s.",
        booking_id,
        user_name,
        user_email,
        room_name,
        end_time,
    )

    if push_token:
        send_expo_push(
            tokens=[push_token],
            title=title,
            body=message,
            data={"booking_id": booking_id, "type": "warning", "action": "rebook_or_vacate"},
        )

    return {
        "status": "delivered",
        "type": "expiry_warning",
        "booking_id": booking_id,
        "recipient": user_email,
        "title": title,
        "message": message,
    }


@celery_app.task(name="notifier.send_session_over_alert")
def send_session_over_alert(
    booking_id: int,
    user_name: str,
    user_email: str,
    room_name: str,
    booking_date: str,
    end_time: str,
    push_token: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Alerts user when their 1-hour rehearsal slot is officially completed.
    Triggers the 4-loop signature Google AI Studio alert chime and prompts vacating the room.
    """
    title = "🛑 SESSION IS NOW OVER // PLEASE VACATE"
    message = (
        f"Your rehearsal slot ended at {_format_time_12h(end_time)}. "
        "The session is now officially over. Please pack up all instruments and vacate the room for the next band."
    )
    logger.warning(
        "🛑 [SESSION OVER ALERT] Slot #%s completed for %s (%s). Room: %s. Ended at: %s.",
        booking_id,
        user_name,
        user_email,
        room_name,
        end_time,
    )

    if push_token:
        send_expo_push(
            tokens=[push_token],
            title=title,
            body=message,
            data={"booking_id": booking_id, "type": "alert", "action": "session_over", "sound_loops": 4},
        )

    return {
        "status": "delivered",
        "type": "session_over",
        "booking_id": booking_id,
        "recipient": user_email,
        "title": title,
        "message": message,
        "sound_loops": 4,
    }


@celery_app.task(name="notifier.send_acoustic_warning")
def send_acoustic_warning(
    room_name: str,
    effective_decibels: float,
    max_threshold: float,
    violating_instruments: str,
) -> Dict[str, Any]:
    """
    Broadcasts high-priority alert to sound engineers / room monitors.
    """
    logger.warning(
        "⚠️ [ACOUSTIC ALERT] Room '%s' approached noise ceiling: %s dB / %s dB threshold. Instruments: %s",
        room_name,
        effective_decibels,
        max_threshold,
        violating_instruments,
    )
    return {
        "status": "alert_dispatched",
        "room": room_name,
        "effective_db": effective_decibels,
        "ceiling_db": max_threshold,
    }


# Celery Beat Scheduled Tasks
celery_app.conf.beat_schedule = {
    "check-session-expiry-every-minute": {
        "task": "notifier.check_session_expiry_reminders",
        "schedule": 60.0,
    },
    "check-session-over-every-minute": {
        "task": "notifier.check_session_over_alerts",
        "schedule": 60.0,
    },
    "upcoming-session-reminder-every-5-minutes": {
        "task": "notifier.check_upcoming_sessions_reminder",
        "schedule": 300.0,
    },
    # Daily cleanup at 03:30 IST to keep notification storage compact
    "prune-old-notifications-daily": {
        "task": "notifier.prune_old_notifications",
        "schedule": crontab(hour=3, minute=30),
    },
}


def _claim_dedup_key(r_client, key: str, ttl_seconds: int = 7200) -> bool:
    """Atomically claims a Redis dedup key using SET NX EX so workers never double-send."""
    return bool(r_client.set(key, "1", ex=ttl_seconds, nx=True))


@celery_app.task(name="notifier.check_session_expiry_reminders")
def check_session_expiry_reminders() -> str:
    """
    Periodic Celery Beat worker:
    Queries PostgreSQL for confirmed bookings ending in ~15 minutes (between 10 and 16 minutes from now).
    Ensures idempotency via Redis key saraang:expiry_reminder_sent:{booking_id} with 2-hour TTL.
    """
    async def _async_scan():
        conn = None
        try:
            conn = await asyncpg.connect(DATABASE_URL)
            # Find active bookings ending within 9 to 16 minutes from current time today
            query = """
                SELECT b.id, b.booking_date, b.start_time, b.end_time, b.user_id,
                       u.name as user_name, u.email as user_email, u.push_token,
                       r.name as room_name, st.name as session_name
                FROM bookings b
                JOIN users u ON b.user_id = u.id
                JOIN rooms r ON b.room_id = r.id
                JOIN session_types st ON b.session_type_id = st.id
                WHERE b.status = 'Confirmed'
                  AND b.booking_date = (now() AT TIME ZONE $1)::date
                  AND (b.booking_date + b.end_time) > (now() AT TIME ZONE $1)
                  AND ((b.booking_date + b.end_time) - (now() AT TIME ZONE $1)) BETWEEN INTERVAL '9 minutes' AND INTERVAL '16 minutes';
            """
            rows = await conn.fetch(query, CAMPUS_TZ)
            if not rows:
                return "Scan complete: 0 sessions ending in 15 minutes."

            # Redis client for idempotency
            r_client = redis.from_url(REDIS_URL, decode_responses=True)
            reminders_sent = 0

            for r in rows:
                booking_id = r["id"]
                redis_key = f"saraang:expiry_reminder_sent:{booking_id}"
                if not _claim_dedup_key(r_client, redis_key, 7200):
                    continue

                # Insert into notifications history table
                title = "⚠️ 15 MINS REMAINING // REBOOK OR VACATE"
                msg = (
                    f"Your {r['session_name']} slot ends at {_format_time_12h(r['end_time'])}. "
                    "Please either rebook an available upcoming slot or prepare to vacate the room."
                )
                try:
                    await conn.execute(
                        """
                        INSERT INTO notifications (user_id, booking_id, title, message, type, channel, action_type)
                        VALUES ($1, $2, $3, $4, 'warning', 'PUSH', 'rebook_or_vacate')
                        """,
                        r["user_id"],
                        booking_id,
                        title,
                        msg,
                    )
                except Exception as db_err:
                    logger.warning("Could not insert notification into DB: %s", db_err)

                # Send push notification
                send_session_expiry_warning(
                    booking_id=booking_id,
                    user_name=r["user_name"],
                    user_email=r["user_email"],
                    room_name=r["room_name"],
                    booking_date=str(r["booking_date"]),
                    end_time=str(r["end_time"]),
                    push_token=r["push_token"],
                )
                reminders_sent += 1

            return f"Scan complete: {reminders_sent} 15-minute slot expiry warnings sent."
        except Exception as e:
            logger.error("Error in check_session_expiry_reminders: %s", e)
            return f"Scan error: {e}"
        finally:
            if conn:
                await conn.close()

    try:
        return asyncio.run(_async_scan())
    except Exception as exc:
        return f"Scan wrapper exception: {exc}"


@celery_app.task(name="notifier.check_session_over_alerts")
def check_session_over_alerts() -> str:
    """
    Periodic Celery Beat worker:
    Queries PostgreSQL for confirmed bookings that reached the end of their slot within the last 5 minutes.
    Dispatches session over alert with 4-loop signature Google AI Studio chime.
    Ensures idempotency via Redis key saraang:session_over_sent:{booking_id} with 2-hour TTL.
    """
    async def _async_scan():
        conn = None
        try:
            conn = await asyncpg.connect(DATABASE_URL)
            query = """
                SELECT b.id, b.booking_date, b.start_time, b.end_time, b.user_id,
                       u.name as user_name, u.email as user_email, u.push_token,
                       r.name as room_name, st.name as session_name
                FROM bookings b
                JOIN users u ON b.user_id = u.id
                JOIN rooms r ON b.room_id = r.id
                JOIN session_types st ON b.session_type_id = st.id
                WHERE b.status = 'Confirmed'
                  AND b.booking_date = (now() AT TIME ZONE $1)::date
                  AND (now() AT TIME ZONE $1) >= (b.booking_date + b.end_time)
                  AND ((now() AT TIME ZONE $1) - (b.booking_date + b.end_time)) <= INTERVAL '5 minutes';
            """
            rows = await conn.fetch(query, CAMPUS_TZ)
            if not rows:
                return "Scan complete: 0 sessions completed in the last 5 minutes."

            r_client = redis.from_url(REDIS_URL, decode_responses=True)
            alerts_sent = 0

            for r in rows:
                booking_id = r["id"]
                redis_key = f"saraang:session_over_sent:{booking_id}"
                if not _claim_dedup_key(r_client, redis_key, 7200):
                    continue

                title = "🛑 SESSION IS NOW OVER // PLEASE VACATE"
                msg = (
                    f"Your {r['session_name']} slot ended at {_format_time_12h(r['end_time'])}. "
                    "The session is now officially over. Please pack up all instruments and vacate the room for the next band."
                )
                try:
                    await conn.execute(
                        """
                        INSERT INTO notifications (user_id, booking_id, title, message, type, channel, action_type)
                        VALUES ($1, $2, $3, $4, 'alert', 'PUSH', 'session_over')
                        """,
                        r["user_id"],
                        booking_id,
                        title,
                        msg,
                    )
                except Exception as db_err:
                    logger.warning("Could not insert session over notification into DB: %s", db_err)

                send_session_over_alert(
                    booking_id=booking_id,
                    user_name=r["user_name"],
                    user_email=r["user_email"],
                    room_name=r["room_name"],
                    booking_date=str(r["booking_date"]),
                    end_time=str(r["end_time"]),
                    push_token=r["push_token"],
                )
                alerts_sent += 1

            return f"Scan complete: {alerts_sent} session-over alerts sent."
        except Exception as e:
            logger.error("Error in check_session_over_alerts: %s", e)
            return f"Scan error: {e}"
        finally:
            if conn:
                await conn.close()

    try:
        return asyncio.run(_async_scan())
    except Exception as exc:
        return f"Scan wrapper exception: {exc}"


@celery_app.task(name="notifier.check_upcoming_sessions_reminder")
def check_upcoming_sessions_reminder() -> str:
    """
    Sends a single reminder when a confirmed session starts in 10–20 minutes (campus IST).
    Uses atomic Redis dedup keys so students are never spammed.
    """
    async def _async_scan():
        conn = None
        try:
            conn = await asyncpg.connect(DATABASE_URL)
            query = """
                SELECT b.id, b.booking_date, b.start_time, b.end_time, b.user_id,
                       u.name AS user_name, u.email AS user_email, u.push_token,
                       r.name AS room_name, st.name AS session_name
                FROM bookings b
                JOIN users u ON b.user_id = u.id
                JOIN rooms r ON b.room_id = r.id
                JOIN session_types st ON b.session_type_id = st.id
                WHERE b.status = 'Confirmed'
                  AND b.booking_date = (now() AT TIME ZONE $1)::date
                  AND (b.booking_date + b.start_time) > (now() AT TIME ZONE $1)
                  AND ((b.booking_date + b.start_time) - (now() AT TIME ZONE $1))
                      BETWEEN INTERVAL '10 minutes' AND INTERVAL '20 minutes';
            """
            rows = await conn.fetch(query, CAMPUS_TZ)
            if not rows:
                return "Scan complete: 0 upcoming reminders needed."

            r_client = redis.from_url(REDIS_URL, decode_responses=True)
            sent = 0
            for r in rows:
                booking_id = r["id"]
                if not _claim_dedup_key(r_client, f"saraang:upcoming_sent:{booking_id}", 7200):
                    continue
                start_str = _format_time_12h(r["start_time"])
                title = "STARTING SOON // HEAD TO THE STUDIO"
                msg = f"Your {r['session_name']} slot starts at {start_str}."
                try:
                    await conn.execute(
                        """
                        INSERT INTO notifications (user_id, booking_id, title, message, type, channel, action_type)
                        VALUES ($1, $2, $3, $4, 'info', 'PUSH', 'none')
                        """,
                        r["user_id"],
                        booking_id,
                        title,
                        msg,
                    )
                except Exception as db_err:
                    logger.warning("Could not persist upcoming reminder: %s", db_err)
                if r["push_token"]:
                    send_expo_push(
                        [r["push_token"]],
                        title,
                        msg,
                        {"booking_id": booking_id, "type": "upcoming"},
                    )
                sent += 1
            return f"Scan complete: {sent} upcoming session reminders sent."
        except Exception as e:
            logger.error("Error in check_upcoming_sessions_reminder: %s", e)
            return f"Scan error: {e}"
        finally:
            if conn:
                await conn.close()

    try:
        return asyncio.run(_async_scan())
    except Exception as exc:
        return f"Scan wrapper exception: {exc}"


@celery_app.task(name="notifier.prune_old_notifications")
def prune_old_notifications(retention_days: int = 90) -> str:
    """Deletes read notifications older than retention_days to keep DB storage minimal."""
    async def _prune():
        conn = await asyncpg.connect(DATABASE_URL)
        try:
            result = await conn.execute(
                """
                DELETE FROM notifications
                WHERE is_read = TRUE
                  AND created_at < now() - make_interval(days => $1)
                """,
                max(7, int(retention_days)),
            )
            logger.info("Notification prune completed: %s (retention=%dd)", result, retention_days)
            return result
        finally:
            await conn.close()

    try:
        return asyncio.run(_prune())
    except Exception as exc:
        logger.error("Notification prune failed: %s", exc)
        return f"Prune error: {exc}"

