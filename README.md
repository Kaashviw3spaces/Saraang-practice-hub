# 🎵 Saraang App - Practice Hub & AI Acoustic Booking System

High-concurrency music room booking platform with an **AI Acoustic Compatibility Engine**, real-time Redis telemetry, asynchronous notification workers, and PostgreSQL constraint-level overlap prevention.

Built to specifications in [`database_specification_for_ai_agent.md`](database_specification_for_ai_agent.md) and [`gemini-code-1793620553396.md`](gemini-code-1793620553396.md).

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    Client["Client / Frontend"] -->|REST HTTP / JSON| FastAPI["FastAPI Backend (:8001)"]
    FastAPI -->|Async Pool (asyncpg)| Postgres[("PostgreSQL 16 (:5432)")]
    FastAPI -->|Async I/O (redis.asyncio)| Redis[("Redis 7 (:6379)")]
    FastAPI -->|Task Dispatch| CeleryWorker["Celery Worker + Beat"]
    CeleryWorker -->|Pub/Sub & Result Backend| Redis
    CeleryWorker -->|Push Notifications| FCM["FCM / SMS Gateway"]

    subgraph "Core Business Guardrails"
        Rule1["Rule 1: Daily User Limit (3/day)"]
        Rule2["Rule 2: Capacity & Lockdown Check"]
        Rule3["Rule 3: AI Acoustic & Frequency Engine"]
        Excl["Database: EXCLUDE USING gist (Range Overlap Guard)"]
    end

    FastAPI --- Rule1
    FastAPI --- Rule2
    FastAPI --- Rule3
    Postgres --- Excl
```

---

## 🚀 Quick Start

### 1. Launch All Services via Docker Compose
```bash
docker compose up -d
```

This starts:
- `saraang_postgres`: PostgreSQL 16 on port `5432` with auto-seeded schema and acoustic catalogues.
- `saraang_redis`: Redis 7 Alpine on port `6379`.
- `saraang_backend`: FastAPI app running on host port `8001` (internal `8000`).
- `saraang_celery_worker`: Celery worker & Beat scheduler for notifications and session monitoring.

### 2. Verify Running Containers
```bash
docker compose ps
```

### 3. Check System Health
```bash
curl -s http://localhost:8001/health | jq .
```
Expected output:
```json
{
  "status": "healthy",
  "database": "connected",
  "redis": "connected",
  "timestamp": "2026-11-03T04:23:18.931775"
}
```

### 4. Launch the Mobile / Web Frontend (Expo)
```bash
cd frontend
npm start        # Launches Expo dev server (Scan QR on iOS/Android or press 'w' for web)
npm run web      # Directly launches Web view
```

### 5. Interactive Swagger / OpenAPI Docs
Visit [`http://localhost:8001/docs`](http://localhost:8001/docs) in your browser for the interactive OpenAPI documentation and live request playground.

---

## 🧪 Automated Testing Suite

All tests run asynchronously inside the containerized environment:

```bash
# Runs the same suite as GitHub Actions CI (.github/workflows/ci.yml)
docker exec saraang_backend pytest tests/test_ai_engine.py tests/test_m1_auth.py tests/test_m3_admin.py tests/test_m4_notifier.py tests/test_m5_booking_smoke.py tests/test_calendar.py tests/test_edge_cases.py -v
```

### Current Test Coverage:
- **`test_ai_engine.py`**: Logarithmic decibel summation ($60 + 60 = 63.0\text{ dB}$), baseline silence, echo factors, and acoustic compatibility checks.
- **`test_m1_auth.py`**: Google-only Rishihood SSO domain validation (`@rishihood.edu.in` and valid subdomains), rotating JWT/refresh tokens, and endpoint auth lockdown.
- **`test_m3_admin.py`**: Admin bookings overview, override cancellations, blackouts, member role management, and audit logs.
- **`test_m4_notifier.py`**: Reminder formatting (12-hour times), push dispatch, and notification helpers.
- **`test_m5_booking_smoke.py`**: Booking flow smoke checks against PostgreSQL + Redis.
- **`test_calendar.py`**: Encrypted Google Calendar token handling and booking event sync.
- **`test_edge_cases.py`**: Validation, operating hours, and concurrency edge cases.

*(Legacy unauthenticated integration tests in the old `test_api.py` were removed; they remain accessible in Git history.)*

---

## 🔬 AI Acoustic Engine Mathematics

Sound pressure level ($L_p$) does not add linearly ($60\text{ dB} + 60\text{ dB} \neq 120\text{ dB}$). The engine strictly implements logarithmic summation:

$$L_{\text{sum}} = 10 \cdot \log_{10} \left( \sum_{i=1}^n \text{qty}_i \cdot 10^{\frac{L_i}{10}} \right)$$

### Room Reverberation & Echo Factor
Room reflection and damping alter effective sound power according to room acoustics:

$$L_{\text{effective}} = L_{\text{sum}} + 10 \cdot \log_{10}(\text{echo\_factor})$$

* **Echo Factor = 1.0**: Standard acoustic treatment ($0\text{ dB}$ gain).
* **Echo Factor = 1.2**: Live room reflection ($+0.79\text{ dB}$ boost).
* **Echo Factor = 0.2**: Heavily treated acoustic isolation booth ($-6.99\text{ dB}$ damping).

### Frequency Band Conflict Detection
High-energy instruments in low bands (`Low`, `Sub-Bass`) cause standing waves and phase muddiness. If $\ge 2$ low-end sources operate concurrently, or if a strict lockdown recording session detects frequency clashes, the engine issues warnings or triggers automatic rejection.

---

## 🔒 Concurrency & Overlap Prevention

Unlike naive `UNIQUE (room_id, booking_date, start_time)` constraints which:
1. Block re-booking when a session is cancelled.
2. Miss partial time interval overlaps (e.g., `10:00-12:00` vs `11:00-13:00`).

Saraang App uses PostgreSQL's **`btree_gist`** extension with an exclusion constraint on half-open timestamp ranges:

```sql
CONSTRAINT no_overlapping_active_bookings EXCLUDE USING gist (
    room_id WITH =,
    booking_tsrange(booking_date, start_time, end_time) WITH &&
) WHERE (status != 'Cancelled');
```

When an overlap occurs, FastAPI catches the database `ExclusionViolationError` and returns a clean `HTTP 400 Bad Request`.

---

## 📡 REST API Reference

### 1. Catalogues
- `GET /api/rooms`: List music practice rooms and acoustic parameters (`max_decibel_threshold`, `echo_factor`).
- `GET /api/session-types`: List templates (`Session A`, `Session B`, `Jam Session`, `Recording Session`).
- `GET /api/instruments`: List instrument catalogue with `base_decibels` and `frequency_band`.
- `GET /api/rooms/{room_id}/schedule?query_date=YYYY-MM-DD`: Confirmed bookings for a given room.

### 2. Auth & Users
- `POST /api/auth/google`: Sign in with a Rishihood Google ID token (`@rishihood.edu.in` or valid subdomain) and receive rotating JWT access/refresh tokens.
- `GET /api/auth/me` / `PATCH /api/auth/me`: View or update the signed-in member's profile.
- `POST /api/auth/refresh` / `POST /api/auth/logout`: Rotate refresh token or revoke active session tokens.
- `POST /api/users` / `GET /api/users`: Super-admin only (protects member PII).
- `POST /api/users/push-token`: Register an Expo push notification token for the signed-in member.

### 3. AI Acoustic Dry-Run
- `POST /api/bookings/acoustic-check`:
```bash
curl -s -X POST http://localhost:8001/api/bookings/acoustic-check \
  -H "Content-Type: application/json" \
  -d '{
    "room_id": 1,
    "session_type_id": 1,
    "instruments": [
      {"instrument_id": 4, "quantity": 1},
      {"instrument_id": 5, "quantity": 1}
    ]
  }' | jq .
```

### 4. Bookings
- `POST /api/bookings`: Create a reservation.
  - Automatically runs Daily Limit Check (Rule 1).
  - Automatically runs Capacity Check (Rule 2).
  - Automatically runs Acoustic Compatibility Check (Rule 3).
  - Inserts booking and instruments in an atomic transaction.
  - Updates Redis 'Now Playing' live state.
  - Enqueues Celery push notification task.
- `GET /api/bookings`: List bookings (filterable by `booking_date`, `user_id`, `room_id`).
- `POST /api/bookings/{id}/cancel`: Cancels booking, releases the slot, clears Redis, and dispatches cancellation alert.

### 5. Live Redis Telemetry
- `GET /api/dashboard/now-playing`: Retrieves real-time room occupancy, active decibel levels, and instrument telemetry.

### 6. Notifications & Expiry Alerts
- `GET /api/notifications`: Retrieves user notification history and unread counts.
- `GET /api/notifications/active-expiry-check`: Evaluates upcoming slot expirations (15-min warning) and session-over alerts.
- Signature Google AI Studio crystalline chime with automated 3-loop and 4-loop audio alerts.

---

## 🛠️ Management & Teardown

```bash
# View Celery worker task execution logs
docker compose logs -f celery_worker

# Stop all containers (preserve volume data)
docker compose down

# Stop and reset volume data (fresh wipe)
docker compose down -v
```
