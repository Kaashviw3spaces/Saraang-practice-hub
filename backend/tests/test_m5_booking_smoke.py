"""M5 authenticated booking policy smoke tests (verifies untouched core rules)."""
import secrets
from datetime import date, timedelta

import httpx
import pytest
import pytest_asyncio

import authenticator
import main


@pytest_asyncio.fixture
async def api_client():
    async with main.lifespan(main.app):
        transport = httpx.ASGITransport(app=main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            yield client


@pytest.mark.asyncio
async def test_core_booking_rules_and_warning_only_acoustics(api_client):
    nonce = secrets.token_hex(4)
    email = f"m5_{nonce}@nst.rishihood.edu.in"
    target_date = (date.today() + timedelta(days=20)).isoformat()

    async with main.db_pool.acquire() as conn:
        user_id = await conn.fetchval(
            "INSERT INTO users (name, email, role, is_active, email_verified_at) VALUES ($1,$2,'member',TRUE,now()) RETURNING id",
            "M5 Tester",
            email,
        )
    headers = {"Authorization": f"Bearer {authenticator.create_access_token(user_id, email, 'member')}"}

    try:
        # Dynamic catalogue lookup (no hardcoded IDs)
        session_types = {s["name"]: s["id"] for s in (await api_client.get("/api/session-types")).json()}
        assert "Session A" in session_types
        assert "Meeting Session" in session_types
        assert "Recording Session" in session_types
        sa_id = session_types["Session A"]
        meeting_id = session_types["Meeting Session"]

        # Operating hours check: outside 06:00-23:00 rejected
        early = await api_client.post(
            "/api/bookings",
            headers=headers,
            json={
                "session_type_id": sa_id,
                "booking_date": target_date,
                "start_time": "05:00:00",
                "end_time": "06:00:00",
                "practice_mode": "Solo Practice",
                "participant_count": 1,
                "instruments": [{"instrument_id": 1, "quantity": 1}],
            },
        )
        assert early.status_code == 400

        # Rule 1: 3 bookings/day succeed, 4th rejected
        created_ids = []
        for hour in ("08:00:00", "09:00:00", "10:00:00"):
            end_h = f"{int(hour[:2]) + 1:02d}:00:00"
            r = await api_client.post(
                "/api/bookings",
                headers=headers,
                json={
                    "session_type_id": sa_id,
                    "booking_date": target_date,
                    "start_time": hour,
                    "end_time": end_h,
                    "practice_mode": "Solo Practice",
                    "participant_count": 1,
                    "instruments": [{"instrument_id": 1, "quantity": 1}],
                },
            )
            assert r.status_code == 201, r.text
            created_ids.append(r.json()["id"])

        fourth = await api_client.post(
            "/api/bookings",
            headers=headers,
            json={
                "session_type_id": meeting_id,
                "booking_date": target_date,
                "start_time": "12:00:00",
                "end_time": "13:00:00",
                "practice_mode": "Club sync",
                "participant_count": 2,
                "instruments": [],
            },
        )
        assert fourth.status_code == 400
        assert "Daily limit of 3" in fourth.text

        # Cancel frees quota -> Meeting Session books cleanly
        assert (await api_client.post(f"/api/bookings/{created_ids[0]}/cancel", headers=headers)).status_code == 200
        meeting = await api_client.post(
            "/api/bookings",
            headers=headers,
            json={
                "session_type_id": meeting_id,
                "booking_date": target_date,
                "start_time": "12:00:00",
                "end_time": "13:00:00",
                "practice_mode": "Club sync",
                "participant_count": 2,
                "instruments": [],
            },
        )
        assert meeting.status_code == 201, meeting.text

        # Warning-only acoustics check returns compatible=True
        rec_id = session_types["Recording Session"]
        ac = await api_client.post(
            "/api/bookings/acoustic-check",
            json={
                "session_type_id": rec_id,
                "practice_mode": "Group Recording",
                "instruments": [
                    {"instrument_id": 1, "quantity": 1},
                    {"instrument_id": 2, "quantity": 2},
                ],
            },
        )
        assert ac.status_code == 200
        assert ac.json()["compatible"] is True
        assert ac.json()["rejection_reasons"] == []
        assert len(ac.json()["warnings"]) > 0
    finally:
        async with main.db_pool.acquire() as conn:
            await conn.execute("DELETE FROM bookings WHERE user_id = $1", user_id)
            await conn.execute("DELETE FROM users WHERE id = $1", user_id)
