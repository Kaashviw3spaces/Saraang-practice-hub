"""M1 security tests: Google-only auth, domain validation, and endpoint lockdown."""
import secrets
from datetime import date, timedelta
from unittest.mock import patch

import httpx
import pytest
import pytest_asyncio
from fastapi import HTTPException

import authenticator
import main


# -----------------------------------------------------------------------------
# Pure unit tests: domain validation & JWT separation
# -----------------------------------------------------------------------------

@pytest.mark.parametrize(
    "email",
    [
        "student@rishihood.edu.in",
        "STUDENT.25@RISHIHOOD.EDU.IN",
        "dev@sst.rishihood.edu.in",
        "a@sub.dept.rishihood.edu.in",
    ],
)
def test_rishihood_domain_accepts_valid_emails(email):
    assert authenticator.is_rishihood_email(email) is True


@pytest.mark.parametrize(
    "email",
    [
        "",
        "no-at-sign.rishihood.edu.in",
        "user@gmail.com",
        "user@evil-rishihood.edu.in",
        "user@rishihood.edu.in.evil.com",
        "user@.rishihood.edu.in",
        "user@-bad.rishihood.edu.in",
        "a@b@rishihood.edu.in",
        "bad..dot@rishihood.edu.in",
        "user name@rishihood.edu.in",
        "@rishihood.edu.in",
    ],
)
def test_rishihood_domain_rejects_invalid_and_spoofed_emails(email):
    assert authenticator.is_rishihood_email(email) is False


def test_google_id_token_verification_rules(monkeypatch):
    monkeypatch.setenv("GOOGLE_CLIENT_IDS", "test-client.apps.googleusercontent.com")

    valid_claims = {
        "iss": "https://accounts.google.com",
        "aud": "test-client.apps.googleusercontent.com",
        "sub": "google-sub-12345",
        "email": "maya@sst.rishihood.edu.in",
        "email_verified": True,
        "name": "Maya Rao",
        "hd": "sst.rishihood.edu.in",
        "picture": "https://example.com/p.png",
    }

    with patch("authenticator.google_id_token.verify_oauth2_token", return_value=valid_claims):
        result = authenticator.verify_google_id_token("valid.token.here")
        assert result["email"] == "maya@sst.rishihood.edu.in"
        assert result["google_sub"] == "google-sub-12345"

    # Unverified email -> 403
    unverified = {**valid_claims, "email_verified": False}
    with patch("authenticator.google_id_token.verify_oauth2_token", return_value=unverified):
        with pytest.raises(HTTPException) as exc:
            authenticator.verify_google_id_token("tok")
        assert exc.value.status_code == 403

    # Non-Rishihood email -> 403
    wrong_domain = {**valid_claims, "email": "maya@gmail.com", "hd": "gmail.com"}
    with patch("authenticator.google_id_token.verify_oauth2_token", return_value=wrong_domain):
        with pytest.raises(HTTPException) as exc:
            authenticator.verify_google_id_token("tok")
        assert exc.value.status_code == 403

    # Wrong hosted domain -> 403
    wrong_hd = {**valid_claims, "hd": "evil-rishihood.edu.in"}
    with patch("authenticator.google_id_token.verify_oauth2_token", return_value=wrong_hd):
        with pytest.raises(HTTPException) as exc:
            authenticator.verify_google_id_token("tok")
        assert exc.value.status_code == 403

    # Wrong audience -> 401
    wrong_aud = {**valid_claims, "aud": "other-client.apps.googleusercontent.com"}
    with patch("authenticator.google_id_token.verify_oauth2_token", return_value=wrong_aud):
        with pytest.raises(HTTPException) as exc:
            authenticator.verify_google_id_token("tok")
        assert exc.value.status_code == 401

    # Wrong issuer -> 401
    wrong_iss = {**valid_claims, "iss": "https://evil.example.com"}
    with patch("authenticator.google_id_token.verify_oauth2_token", return_value=wrong_iss):
        with pytest.raises(HTTPException) as exc:
            authenticator.verify_google_id_token("tok")
        assert exc.value.status_code == 401


def test_access_and_refresh_token_separation():
    access = authenticator.create_access_token(42, "a@rishihood.edu.in", "member")
    refresh = authenticator.create_refresh_token(42, "a@rishihood.edu.in", "member")

    assert authenticator.decode_token(access, "access")["sub"] == "42"
    assert authenticator.decode_token(refresh, "refresh")["sub"] == "42"

    with pytest.raises(HTTPException) as exc:
        authenticator.decode_token(refresh, "access")
    assert exc.value.status_code == 401

    with pytest.raises(HTTPException) as exc:
        authenticator.decode_token(access, "refresh")
    assert exc.value.status_code == 401

    # Tampered signature rejected
    tampered = access[:-2] + ("AA" if not access.endswith("AA") else "BB")
    with pytest.raises(HTTPException) as exc:
        authenticator.decode_token(tampered, "access")
    assert exc.value.status_code == 401


# -----------------------------------------------------------------------------
# Integration tests: live DB + Redis + endpoint authorization matrix
# -----------------------------------------------------------------------------

@pytest_asyncio.fixture
async def api_client():
    async with main.lifespan(main.app):
        transport = httpx.ASGITransport(app=main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            yield client


@pytest.mark.asyncio
async def test_unauthenticated_endpoints_locked_down(api_client):
    # Public non-PII routes remain accessible
    assert (await api_client.get("/health")).status_code == 200
    assert (await api_client.get("/api/rooms")).status_code == 200
    assert (await api_client.get("/api/sessions/live")).status_code == 200

    # Private / mutating endpoints reject anonymous callers with 401
    for method, url, payload in [
        ("GET", "/api/auth/me", None),
        ("GET", "/api/users", None),
        ("POST", "/api/users", {"name": "X", "email": "x@rishihood.edu.in"}),
        ("POST", "/api/users/push-token", {"push_token": "ExponentPushToken[abc]"}),
        ("GET", "/api/bookings", None),
        ("POST", "/api/bookings", {"session_type_id": 1, "booking_date": "2026-12-30", "start_time": "10:00:00", "end_time": "11:00:00"}),
        ("POST", "/api/bookings/1/cancel", None),
        ("GET", "/api/notifications", None),
        ("PATCH", "/api/notifications/1/read", None),
        ("POST", "/api/notifications/mark-all-read", None),
        ("GET", "/api/notifications/active-expiry-check", None),
        ("POST", "/api/notifications/simulate-expiry-warning", None),
        ("POST", "/api/notifications/simulate-session-over", None),
    ]:
        resp = await api_client.request(method, url, json=payload)
        assert resp.status_code == 401, f"{method} {url} returned {resp.status_code}"

    # Removed insecure legacy auth routes return 404/405
    assert (await api_client.post("/api/auth/login", json={})).status_code in (404, 405)
    assert (await api_client.post("/api/auth/otp/send", json={"email": "a@rishihood.edu.in"})).status_code in (404, 405)


@pytest.mark.asyncio
async def test_google_auth_ownership_and_rotation(api_client, monkeypatch):
    monkeypatch.setenv("GOOGLE_CLIENT_IDS", "test-client.apps.googleusercontent.com")
    nonce = secrets.token_hex(4)
    email_a = f"m1a_{nonce}@sst.rishihood.edu.in"
    email_b = f"m1b_{nonce}@rishihood.edu.in"
    sub_a = f"sub-a-{nonce}"
    sub_b = f"sub-b-{nonce}"
    target_date = (date.today() + timedelta(days=10)).isoformat()

    def sign_in_as(email, sub, name):
        claims = {
            "iss": "https://accounts.google.com",
            "aud": "test-client.apps.googleusercontent.com",
            "sub": sub,
            "email": email,
            "email_verified": True,
            "name": name,
            "hd": "sst.rishihood.edu.in",
        }
        return patch("authenticator.google_id_token.verify_oauth2_token", return_value=claims)

    try:
        with sign_in_as(email_a, sub_a, "Member A"):
            ra = await api_client.post("/api/auth/google", json={"id_token": "tok-a"})
        assert ra.status_code == 200, ra.text
        data_a = ra.json()
        user_a_id = data_a["user"]["id"]
        headers_a = {"Authorization": f"Bearer {data_a['access_token']}"}
        refresh_a = data_a["refresh_token"]

        with sign_in_as(email_b, sub_b, "Member B"):
            rb = await api_client.post("/api/auth/google", json={"id_token": "tok-b"})
        assert rb.status_code == 200, rb.text
        data_b = rb.json()
        user_b_id = data_b["user"]["id"]
        headers_b = {"Authorization": f"Bearer {data_b['access_token']}"}

        # Member cannot call admin endpoints
        assert (await api_client.get("/api/users", headers=headers_a)).status_code == 403
        assert (await api_client.post("/api/notifications/simulate-expiry-warning", headers=headers_a)).status_code == 403

        # PATCH /api/auth/me updates allowed preference fields
        upd = await api_client.patch(
            "/api/auth/me",
            headers=headers_a,
            json={"primary_instrument": "Drums", "fun_tags": ["Groove"]},
        )
        assert upd.status_code == 200
        assert upd.json()["user"]["primary_instrument"] == "Drums"
        assert upd.json()["user"]["role"] == "member"

        # Member A books while spoofing Member B's user_id -> booking belongs to Member A
        book_resp = await api_client.post(
            "/api/bookings",
            headers=headers_a,
            json={
                "user_id": user_b_id,
                "session_type_id": 1,
                "booking_date": target_date,
                "start_time": "10:00:00",
                "end_time": "11:00:00",
                "practice_mode": "Solo Practice",
                "participant_count": 1,
                "instruments": [{"instrument_id": 1, "quantity": 1}],
            },
        )
        assert book_resp.status_code == 201, book_resp.text
        booking = book_resp.json()
        assert booking["user_id"] == user_a_id
        booking_id = booking["id"]

        # Member B cannot view Member A's bookings or cancel Member A's booking
        b_list = await api_client.get(f"/api/bookings?user_id={user_a_id}", headers=headers_b)
        assert b_list.status_code == 200
        assert all(row["user_id"] == user_b_id for row in b_list.json())

        b_cancel = await api_client.post(f"/api/bookings/{booking_id}/cancel", headers=headers_b)
        assert b_cancel.status_code == 403

        # Member A cancels own booking cleanly
        a_cancel = await api_client.post(f"/api/bookings/{booking_id}/cancel", headers=headers_a)
        assert a_cancel.status_code == 200

        # Refresh rotates token and revokes old refresh token
        ref_resp = await api_client.post("/api/auth/refresh", json={"refresh_token": refresh_a})
        assert ref_resp.status_code == 200
        new_access = ref_resp.json()["access_token"]
        assert (await api_client.post("/api/auth/refresh", json={"refresh_token": refresh_a})).status_code == 401

        # Logout revokes access token immediately
        new_headers = {"Authorization": f"Bearer {new_access}"}
        assert (await api_client.post("/api/auth/logout", headers=new_headers)).status_code == 200
        assert (await api_client.get("/api/auth/me", headers=new_headers)).status_code == 401
    finally:
        async with main.db_pool.acquire() as conn:
            await conn.execute("DELETE FROM bookings WHERE user_id IN (SELECT id FROM users WHERE email = ANY($1::text[]))", [email_a, email_b])
            await conn.execute("DELETE FROM users WHERE email = ANY($1::text[])", [email_a, email_b])
