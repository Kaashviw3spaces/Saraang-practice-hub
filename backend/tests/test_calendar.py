"""Tests for optional Google Calendar two-way sync (Option 2)."""
import secrets
from datetime import date, time, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
import pytest_asyncio

import authenticator
import google_calendar
import main


def test_refresh_token_encryption_roundtrip():
    secret_refresh = "1//0gFakeRefreshTokenForTesting"
    enc = google_calendar.encrypt_token(secret_refresh)
    assert enc != secret_refresh
    assert secret_refresh not in enc
    assert google_calendar.decrypt_token(enc) == secret_refresh
    assert google_calendar.decrypt_token("not-a-valid-fernet-token") is None


def test_event_payload_uses_ist_timezone_and_reminder():
    payload = google_calendar._build_event_payload(
        booking_id=7,
        session_name="Session A",
        room_name="Studio A - Live Room",
        booking_date=date(2027, 1, 15),
        start_time=time(16, 0, 0),
        end_time=time(17, 0, 0),
        practice_mode="Solo Practice",
        participant_count=1,
    )
    assert payload["start"] == {"dateTime": "2027-01-15T16:00:00", "timeZone": "Asia/Kolkata"}
    assert payload["end"] == {"dateTime": "2027-01-15T17:00:00", "timeZone": "Asia/Kolkata"}
    assert payload["reminders"]["overrides"] == [{"method": "popup", "minutes": 15}]
    assert "Session A" in payload["summary"]
    assert "Studio A" not in payload["summary"]
    assert "Studio A" not in payload["location"]


@pytest_asyncio.fixture
async def api_client():
    async with main.lifespan(main.app):
        transport = httpx.ASGITransport(app=main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            yield client


@pytest.mark.asyncio
async def test_calendar_connect_auto_add_and_auto_delete(api_client, monkeypatch):
    monkeypatch.setenv("GOOGLE_OAUTH_CLIENT_ID", "test-web.apps.googleusercontent.com")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "test-secret")

    nonce = secrets.token_hex(4)
    email = f"cal_{nonce}@nst.rishihood.edu.in"
    target_date = (date.today() + timedelta(days=25)).isoformat()

    async with main.db_pool.acquire() as conn:
        user_id = await conn.fetchval(
            "INSERT INTO users (name, email, role, is_active, email_verified_at) VALUES ($1,$2,'member',TRUE,now()) RETURNING id",
            "Calendar Tester",
            email,
        )
    headers = {"Authorization": f"Bearer {authenticator.create_access_token(user_id, email, 'member')}"}

    try:
        # Unauthenticated status -> 401
        assert (await api_client.get("/api/calendar/status")).status_code == 401

        # Initially disconnected
        st = await api_client.get("/api/calendar/status", headers=headers)
        assert st.status_code == 200
        assert st.json()["connected"] is False

        # Connect using mocked Google code exchange
        fake_tokens = {"refresh_token": "1//fake-offline-token", "access_token": "ya29.fake"}
        with patch("google_calendar.exchange_calendar_auth_code", new=AsyncMock(return_value=fake_tokens)):
            conn_resp = await api_client.post(
                "/api/calendar/connect",
                headers=headers,
                json={"code": "4/0fake-auth-code", "redirect_uri": "http://localhost:8081"},
            )
        assert conn_resp.status_code == 200, conn_resp.text
        assert conn_resp.json()["status"] == "connected"

        st2 = await api_client.get("/api/calendar/status", headers=headers)
        assert st2.json()["connected"] is True

        # Ensure DB stored ciphertext, not plaintext refresh token
        async with main.db_pool.acquire() as conn:
            stored = await conn.fetchval("SELECT google_calendar_refresh_token_enc FROM users WHERE id = $1", user_id)
        assert stored and "1//fake-offline-token" not in stored

        # Mock Calendar API event creation & deletion
        create_resp_mock = MagicMock(status_code=200)
        create_resp_mock.json.return_value = {"id": "gcal_ev_123"}
        delete_resp_mock = MagicMock(status_code=204)

        mock_http = AsyncMock()
        mock_http.__aenter__.return_value.post = AsyncMock(return_value=create_resp_mock)
        mock_http.__aenter__.return_value.delete = AsyncMock(return_value=delete_resp_mock)

        with patch("google_calendar._refresh_access_token", new=AsyncMock(return_value="ya29.live")), \
             patch("google_calendar.httpx.AsyncClient", return_value=mock_http):
            book_resp = await api_client.post(
                "/api/bookings",
                headers=headers,
                json={
                    "session_type_id": 1,
                    "booking_date": target_date,
                    "start_time": "16:00:00",
                    "end_time": "17:00:00",
                    "practice_mode": "Solo Practice",
                    "participant_count": 1,
                    "instruments": [{"instrument_id": 1, "quantity": 1}],
                },
            )
            assert book_resp.status_code == 201, book_resp.text
            booking = book_resp.json()
            assert booking["google_calendar_event_id"] == "gcal_ev_123"

            # GET /api/bookings includes google_calendar_event_id for own booking
            list_resp = await api_client.get("/api/bookings", headers=headers)
            assert any(b["id"] == booking["id"] and b["google_calendar_event_id"] == "gcal_ev_123" for b in list_resp.json())

            # Cancel deletes Calendar event automatically
            cancel_resp = await api_client.post(f"/api/bookings/{booking['id']}/cancel", headers=headers)
            assert cancel_resp.status_code == 200
            mock_http.__aenter__.return_value.delete.assert_awaited_once()

        # Disconnect clears encrypted token
        with patch("google_calendar.httpx.AsyncClient", return_value=mock_http):
            disc = await api_client.post("/api/calendar/disconnect", headers=headers)
        assert disc.status_code == 200
        assert (await api_client.get("/api/calendar/status", headers=headers)).json()["connected"] is False
    finally:
        async with main.db_pool.acquire() as conn:
            await conn.execute("DELETE FROM bookings WHERE user_id = $1", user_id)
            await conn.execute("DELETE FROM users WHERE id = $1", user_id)
