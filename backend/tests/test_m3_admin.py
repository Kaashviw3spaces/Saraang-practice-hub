"""M3 tests: role-based access, blackouts, override cancel, suspension, and audit logs."""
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
async def test_admin_roles_blackouts_override_and_suspension(api_client):
    nonce = secrets.token_hex(4)
    emails = [
        f"m3_member_{nonce}@rishihood.edu.in",
        f"m3_lead_{nonce}@rishihood.edu.in",
        f"m3_admin_{nonce}@rishihood.edu.in",
    ]
    target_date = (date.today() + timedelta(days=12)).isoformat()
    blackout_id = None

    async with main.db_pool.acquire() as conn:
        member_id = await conn.fetchval(
            "INSERT INTO users (name, email, role, is_active, email_verified_at) VALUES ($1,$2,'member',TRUE,now()) RETURNING id",
            "M3 Member", emails[0],
        )
        lead_id = await conn.fetchval(
            "INSERT INTO users (name, email, role, is_active, email_verified_at) VALUES ($1,$2,'lead',TRUE,now()) RETURNING id",
            "M3 Lead", emails[1],
        )
        admin_id = await conn.fetchval(
            "INSERT INTO users (name, email, role, is_active, email_verified_at) VALUES ($1,$2,'admin',TRUE,now()) RETURNING id",
            "M3 Admin", emails[2],
        )

    h_member = {"Authorization": f"Bearer {authenticator.create_access_token(member_id, emails[0], 'member')}"}
    h_lead = {"Authorization": f"Bearer {authenticator.create_access_token(lead_id, emails[1], 'lead')}"}
    h_admin = {"Authorization": f"Bearer {authenticator.create_access_token(admin_id, emails[2], 'admin')}"}

    try:
        # Public policy & blackouts routes work without auth
        pol = await api_client.get("/api/policy")
        assert pol.status_code == 200
        assert len(pol.json()["booking_rules"]) > 0
        assert (await api_client.get("/api/blackouts")).status_code == 200

        # Regular member blocked from all admin routes
        for method, url, body in [
            ("GET", "/api/admin/bookings", None),
            ("GET", "/api/admin/blackouts", None),
            ("GET", "/api/admin/members", None),
            ("GET", "/api/admin/audit-logs", None),
            ("PATCH", f"/api/admin/members/{member_id}", {"role": "admin"}),
            ("PATCH", "/api/admin/rooms/1", {"max_decibel_threshold": 100}),
        ]:
            assert (await api_client.request(method, url, headers=h_member, json=body)).status_code == 403

        # Lead cannot promote members, edit room acoustics, read audit logs, or view /api/users PII
        assert (await api_client.patch(f"/api/admin/members/{member_id}", headers=h_lead, json={"role": "admin"})).status_code == 403
        assert (await api_client.patch("/api/admin/rooms/1", headers=h_lead, json={"max_decibel_threshold": 100})).status_code == 403
        assert (await api_client.get("/api/admin/audit-logs", headers=h_lead)).status_code == 403
        assert (await api_client.get("/api/users", headers=h_lead)).status_code == 403

        # Admin gets security headers on admin routes
        adm_hdr = await api_client.get("/api/admin/members", headers=h_admin)
        assert adm_hdr.status_code == 200
        assert adm_hdr.headers.get("x-content-type-options") == "nosniff"
        assert adm_hdr.headers.get("x-frame-options") == "DENY"
        assert "no-store" in (adm_hdr.headers.get("cache-control") or "")

        # Past blackout rejected
        past_date = (date.today() - timedelta(days=2)).isoformat()
        assert (await api_client.post(
            "/api/admin/blackouts",
            headers=h_lead,
            json={
                "room_id": None,
                "blackout_date": past_date,
                "start_time": "10:00:00",
                "end_time": "11:00:00",
                "reason": "Old blackout",
            },
        )).status_code == 400

        # Lead cannot override-cancel an admin's booking
        admin_book = await api_client.post(
            "/api/bookings",
            headers=h_admin,
            json={
                "session_type_id": 1,
                "booking_date": target_date,
                "start_time": "11:00:00",
                "end_time": "12:00:00",
                "practice_mode": "Solo Practice",
                "participant_count": 1,
                "instruments": [{"instrument_id": 1, "quantity": 1}],
            },
        )
        assert admin_book.status_code == 201, admin_book.text
        admin_booking_id = admin_book.json()["id"]
        assert (await api_client.post(
            f"/api/admin/bookings/{admin_booking_id}/cancel",
            headers=h_lead,
            json={"reason": "Should fail"},
        )).status_code == 403

        # Lead creates campus-wide blackout -> blocks booking cleanly
        bo_resp = await api_client.post(
            "/api/admin/blackouts",
            headers=h_lead,
            json={
                "room_id": None,
                "blackout_date": target_date,
                "start_time": "14:00:00",
                "end_time": "16:00:00",
                "reason": "Annual Fest Soundcheck",
            },
        )
        assert bo_resp.status_code == 201, bo_resp.text
        blackout_id = bo_resp.json()["id"]

        blocked_book = await api_client.post(
            "/api/bookings",
            headers=h_member,
            json={
                "session_type_id": 1,
                "booking_date": target_date,
                "start_time": "14:00:00",
                "end_time": "15:00:00",
                "practice_mode": "Solo Practice",
                "participant_count": 1,
                "instruments": [{"instrument_id": 1, "quantity": 1}],
            },
        )
        assert blocked_book.status_code == 400
        assert "Annual Fest Soundcheck" in blocked_book.text

        # Delete blackout -> booking succeeds
        assert (await api_client.delete(f"/api/admin/blackouts/{blackout_id}", headers=h_lead)).status_code == 200
        blackout_id = None

        ok_book = await api_client.post(
            "/api/bookings",
            headers=h_member,
            json={
                "session_type_id": 1,
                "booking_date": target_date,
                "start_time": "14:00:00",
                "end_time": "15:00:00",
                "practice_mode": "Solo Practice",
                "participant_count": 1,
                "instruments": [{"instrument_id": 1, "quantity": 1}],
            },
        )
        assert ok_book.status_code == 201, ok_book.text
        booking_id = ok_book.json()["id"]

        # Lead override-cancels member's booking
        ov_cancel = await api_client.post(
            f"/api/admin/bookings/{booking_id}/cancel",
            headers=h_lead,
            json={"reason": "Emergency maintenance"},
        )
        assert ov_cancel.status_code == 200

        # Admin cannot suspend or demote self
        assert (await api_client.patch(f"/api/admin/members/{admin_id}", headers=h_admin, json={"is_active": False})).status_code == 400
        assert (await api_client.patch(f"/api/admin/members/{admin_id}", headers=h_admin, json={"role": "member"})).status_code == 400

        # Admin suspends member -> member's access & refresh tokens immediately get 403
        member_refresh = authenticator.create_refresh_token(member_id, emails[0], "member")
        susp = await api_client.patch(
            f"/api/admin/members/{member_id}",
            headers=h_admin,
            json={"is_active": False},
        )
        assert susp.status_code == 200
        assert (await api_client.get("/api/auth/me", headers=h_member)).status_code in (401, 403)
        assert (await api_client.post("/api/auth/refresh", json={"refresh_token": member_refresh})).status_code in (401, 403)

        # Empty update payload rejected
        assert (await api_client.patch(f"/api/admin/members/{member_id}", headers=h_admin, json={})).status_code == 400

        # Duplicate blackout rejected with 409
        bo_dup1 = await api_client.post(
            "/api/admin/blackouts",
            headers=h_lead,
            json={
                "room_id": 1,
                "blackout_date": target_date,
                "start_time": "10:00:00",
                "end_time": "11:00:00",
                "reason": "Tuning",
            },
        )
        assert bo_dup1.status_code == 201
        blackout_id = bo_dup1.json()["id"]
        bo_dup2 = await api_client.post(
            "/api/admin/blackouts",
            headers=h_lead,
            json={
                "room_id": 1,
                "blackout_date": target_date,
                "start_time": "10:00:00",
                "end_time": "11:00:00",
                "reason": "Tuning duplicate",
            },
        )
        assert bo_dup2.status_code == 409

        # Audit logs recorded actions (admin-only)
        logs = await api_client.get("/api/admin/audit-logs", headers=h_admin)
        assert logs.status_code == 200
        actions = {row["action"] for row in logs.json()}
        assert {"blackout.create", "blackout.delete", "booking.override_cancel", "member.update"}.issubset(actions)
    finally:
        async with main.db_pool.acquire() as conn:
            if blackout_id:
                await conn.execute("DELETE FROM room_blackouts WHERE id = $1", blackout_id)
            await conn.execute("DELETE FROM audit_logs WHERE actor_email = ANY($1::text[])", emails)
            await conn.execute("DELETE FROM bookings WHERE user_id = ANY($1::int[])", [member_id, lead_id, admin_id])
            await conn.execute("DELETE FROM users WHERE id = ANY($1::int[])", [member_id, lead_id, admin_id])
