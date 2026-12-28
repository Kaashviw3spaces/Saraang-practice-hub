"""Edge-case regression tests covering real bugs caught pre-M6."""
import secrets
from datetime import date, timedelta

import httpx
import pytest
import pytest_asyncio

import authenticator
import main
import notifier


def test_celery_periodic_scans_run_without_timezone_errors():
    """Catches the missing f-string bug where Postgres saw literal '{CAMPUS_TZ}'."""
    res_expiry = notifier.check_session_expiry_reminders()
    res_over = notifier.check_session_over_alerts()
    res_upcoming = notifier.check_upcoming_sessions_reminder()

    for res in (res_expiry, res_over, res_upcoming):
        assert "Scan error" not in res, f"Unexpected scan error: {res}"
        assert "not recognized" not in res, f"Timezone bug returned: {res}"


@pytest_asyncio.fixture
async def api_client():
    async with main.lifespan(main.app):
        transport = httpx.ASGITransport(app=main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            yield client


@pytest.mark.asyncio
async def test_edge_cases_blackout_slots_duplicate_instruments_and_validation(api_client):
    nonce = secrets.token_hex(4)
    email = f"edge_{nonce}@nst.rishihood.edu.in"
    admin_email = f"edge_adm_{nonce}@rishihood.edu.in"
    target_date = (main.campus_today() + timedelta(days=30)).isoformat()

    async with main.db_pool.acquire() as conn:
        user_id = await conn.fetchval(
            "INSERT INTO users (name, email, role, is_active, email_verified_at) VALUES ($1,$2,'member',TRUE,now()) RETURNING id",
            "Edge User", email,
        )
        admin_id = await conn.fetchval(
            "INSERT INTO users (name, email, role, is_active, email_verified_at) VALUES ($1,$2,'admin',TRUE,now()) RETURNING id",
            "Edge Admin", admin_email,
        )

    h_user = {"Authorization": f"Bearer {authenticator.create_access_token(user_id, email, 'member')}"}
    h_admin = {"Authorization": f"Bearer {authenticator.create_access_token(admin_id, admin_email, 'admin')}"}
    blackout_id = None

    try:
        # 1. Unknown session type -> 404
        assert (await api_client.get(f"/api/sessions/999999/slots?date={target_date}")).status_code == 404

        # 1b. Past date cannot be booked and all its slots show unavailable
        yesterday = (main.campus_today() - timedelta(days=1)).isoformat()
        past_slots = (await api_client.get(f"/api/sessions/1/slots?date={yesterday}")).json()["slots"]
        assert len(past_slots) > 0 and all(s["is_available"] is False for s in past_slots)
        past_book = await api_client.post(
            "/api/bookings",
            headers=h_user,
            json={
                "session_type_id": 1,
                "booking_date": yesterday,
                "start_time": "16:00:00",
                "end_time": "17:00:00",
                "practice_mode": "Solo Practice",
                "participant_count": 1,
                "instruments": [{"instrument_id": 1, "quantity": 1}],
            },
        )
        assert past_book.status_code == 400
        assert "past date" in past_book.text.lower()

        # 2. end_time <= start_time -> 400
        bad_time = await api_client.post(
            "/api/bookings",
            headers=h_user,
            json={
                "session_type_id": 1,
                "booking_date": target_date,
                "start_time": "16:00:00",
                "end_time": "15:00:00",
                "practice_mode": "Solo Practice",
                "participant_count": 1,
                "instruments": [{"instrument_id": 1, "quantity": 1}],
            },
        )
        assert bad_time.status_code == 400

        # 3. Invalid negative/zero participant count -> 422
        bad_count = await api_client.post(
            "/api/bookings",
            headers=h_user,
            json={
                "session_type_id": 1,
                "booking_date": target_date,
                "start_time": "16:00:00",
                "end_time": "17:00:00",
                "participant_count": 0,
                "instruments": [],
            },
        )
        assert bad_count.status_code == 422

        # 4. Duplicate instrument_id items merge cleanly in Collaborative Practice (no composite PK 500 error)
        dup_inst = await api_client.post(
            "/api/bookings",
            headers=h_user,
            json={
                "session_type_id": 1,
                "booking_date": target_date,
                "start_time": "09:00:00",
                "end_time": "10:00:00",
                "practice_mode": "Collaborative Practice",
                "participant_count": 3,
                "instruments": [
                    {"instrument_id": 3, "quantity": 1},
                    {"instrument_id": 3, "quantity": 2},
                ],
            },
        )
        assert dup_inst.status_code == 201, dup_inst.text
        booking_id = dup_inst.json()["id"]
        async with main.db_pool.acquire() as conn:
            qty = await conn.fetchval(
                "SELECT quantity FROM booking_instruments WHERE booking_id = $1 AND instrument_id = 3",
                booking_id,
            )
        assert qty == 3

        # 5. Campus-wide blackout shows up as unavailable inside slot picker
        bo_resp = await api_client.post(
            "/api/admin/blackouts",
            headers=h_admin,
            json={
                "room_id": None,
                "blackout_date": target_date,
                "start_time": "15:00:00",
                "end_time": "17:00:00",
                "reason": "Campus Convocation",
            },
        )
        assert bo_resp.status_code == 201
        blackout_id = bo_resp.json()["id"]

        slots_resp = await api_client.get(f"/api/sessions/1/slots?date={target_date}")
        assert slots_resp.status_code == 200
        slots_by_start = {s["start_time"]: s for s in slots_resp.json()["slots"]}
        assert slots_by_start["15:00:00"]["is_available"] is False
        assert "Campus Convocation" in slots_by_start["15:00:00"]["status"]
        assert slots_by_start["16:00:00"]["is_available"] is False
        assert slots_by_start["17:00:00"]["is_available"] is True

        # 6. Double cancel is idempotent (no error)
        c1 = await api_client.post(f"/api/bookings/{booking_id}/cancel", headers=h_user)
        c2 = await api_client.post(f"/api/bookings/{booking_id}/cancel", headers=h_user)
        assert c1.status_code == 200
        assert c2.status_code == 200
    finally:
        async with main.db_pool.acquire() as conn:
            if blackout_id:
                await conn.execute("DELETE FROM room_blackouts WHERE id = $1", blackout_id)
            await conn.execute("DELETE FROM audit_logs WHERE actor_email = $1", admin_email)
            await conn.execute("DELETE FROM bookings WHERE user_id = ANY($1::int[])", [user_id, admin_id])
            await conn.execute("DELETE FROM users WHERE id = ANY($1::int[])", [user_id, admin_id])


@pytest.mark.asyncio
async def test_internal_reminders_tick_auth_and_execution(api_client, monkeypatch):
    # Fail closed when secret is unset
    monkeypatch.delenv("INTERNAL_CRON_SECRET", raising=False)
    r_unconfigured = await api_client.post("/api/internal/reminders/tick")
    assert r_unconfigured.status_code == 503

    # Reject missing or wrong secret
    monkeypatch.setenv("INTERNAL_CRON_SECRET", "super-secret-cron-token")
    r_missing = await api_client.post("/api/internal/reminders/tick")
    assert r_missing.status_code == 403
    r_wrong = await api_client.post(
        "/api/internal/reminders/tick",
        headers={"X-Internal-Secret": "wrong-token"},
    )
    assert r_wrong.status_code == 403

    # Valid secret triggers all 3 scans cleanly
    r_ok = await api_client.post(
        "/api/internal/reminders/tick",
        headers={"X-Internal-Secret": "super-secret-cron-token"},
    )
    assert r_ok.status_code == 200, r_ok.text
    body = r_ok.json()
    assert body["status"] == "ok"
    assert "Scan error" not in body["expiry"]
    assert "Scan error" not in body["session_over"]
    assert "Scan error" not in body["upcoming"]
