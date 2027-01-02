<p align="center">
  <img src="docs/assets/banner.svg" alt="Saarang Practice Hub — Come As You Are, Book Before Someone Else Plugs In" width="100%" />
</p>

<p align="center">
  <a href="https://saraang-api.onrender.com/ready"><img src="https://img.shields.io/badge/LIVE_API-ON_AIR-C6EA3B?style=for-the-badge&labelColor=0D0D0D&logo=render&logoColor=C6EA3B" alt="Live API Status" /></a>
  <img src="https://img.shields.io/badge/FASTAPI-BACKEND-C92B2B?style=for-the-badge&labelColor=0D0D0D&logo=fastapi&logoColor=F4F2EA" alt="FastAPI" />
  <img src="https://img.shields.io/badge/EXPO_51-MOBILE_APP-E5DEC9?style=for-the-badge&labelColor=0D0D0D&logo=expo&logoColor=E5DEC9" alt="Expo React Native" />
  <img src="https://img.shields.io/badge/POSTGRES_16-NO_CLASHES-D99B26?style=for-the-badge&labelColor=0D0D0D&logo=postgresql&logoColor=D99B26" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/REDIS_7-LIVE_STATUS-C92B2B?style=for-the-badge&labelColor=0D0D0D&logo=redis&logoColor=C92B2B" alt="Redis 7" />
  <img src="https://img.shields.io/badge/GOOGLE_LOGIN-RISHIHOOD_ONLY-C6EA3B?style=for-the-badge&labelColor=0D0D0D&logo=google&logoColor=C6EA3B" alt="Google SSO" />
</p>

<p align="center">
  <b>For those about to book — we salute you.</b><br/>
  <sub>The music room booking app for <b>Saarang Music Club, Rishihood University</b>.</sub>
</p>

<p align="center">
  <a href="#-inside-the-app">Screenshots</a> &nbsp;•&nbsp;
  <a href="#-what-it-does">Features</a> &nbsp;•&nbsp;
  <a href="#-how-it-fits-together">How It Works</a> &nbsp;•&nbsp;
  <a href="#-booking-a-room">Booking Flow</a> &nbsp;•&nbsp;
  <a href="#-how-loud-is-too-loud">Sound Math</a> &nbsp;•&nbsp;
  <a href="#-run-it-yourself">Quick Start</a>
</p>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 🎸 Why We Built This

Every college music club knows this fight:
> *"Bro, I booked the room on WhatsApp!"*  
> *"Bro, nobody reads WhatsApp. Also there are already two drummers in here."*

**Saarang Practice Hub** ends the chaos.

Log in with your **Rishihood Google account**, grab a **cool ticket-style pass**, and pick what you're playing. The app checks the noise, picks the right room for you, and makes sure **no two bands get the same slot**.

**Our colors:** Dark stage black `#0D0D0D`, ticket paper cream `#E5DEC9`, loud neon lime `#C6EA3B`, and rock-poster red `#C92B2B`.

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 📱 Inside The App

Real Android screenshots straight from the app. Feels like holding a concert ticket in your hand.

<table>
  <tr>
    <td align="center" width="25%">
      <img src="docs/screenshots/book-slot.jpg" alt="Book Your Slot screen with Session A and Session B tickets" width="100%" /><br/>
      <b>⚡ PICK YOUR TICKET</b><br/>
      <sub>Torn-edge <code>SESSION A</code> &amp; <code>SESSION B</code> passes with rock poster art.</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/booking-wizard.jpg" alt="Booking Wizard showing APPROVED stamp and practice modes" width="100%" /><br/>
      <b>STAMP: <code>APPROVED</code></b><br/>
      <sub>Pick Solo, Group, or Full Band. The rules check themselves.</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/my-passes.jpg" alt="My Rehearsals screen showing 0/3 daily limit" width="100%" /><br/>
      <b>🎟 MY PASSES</b><br/>
      <sub>See your <b>3-a-day</b> limit, upcoming slots &amp; old bookings.</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/profile-card.jpg" alt="Member Profile card with guitarist silhouette" width="100%" /><br/>
      <b>🪪 BAND PASS</b><br/>
      <sub>Your <code>#SRG-1</code> ID card, gear tags &amp; Google Calendar sync.</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## ⚡ What It Does

| # | Feature | In Plain English |
| :--- | :--- | :--- |
| **01** | **Rishihood Google Login** | Only `@rishihood.edu.in` accounts can get in. One tap on mobile. No outsiders. |
| **02** | **Auto Room Pick** | No arguing over rooms. Pick your session and gear — the app picks a free room that fits. |
| **03** | **Smart Noise Check** | Adds up instrument loudness the real way, checks room echo, and warns about muddy bass clashes. |
| **04** | **No Double Bookings** | Even if two bands tap **Book** at the exact same second, only one gets the slot. Cancel a slot and it opens up right away. |
| **05** | **Google Calendar Sync** | Connect once. New bookings pop into your calendar. Cancelled ones disappear. |
| **06** | **Loud Reminders** | Phone alarms go off **15 min before the end** and **at end time** — even with no internet. Plus cloud push alerts. |
| **07** | **Admin Panel** | Club leads can view all bookings, cancel slots, block rooms for events/repairs, and manage roles. |
| **08** | **Costs $0 / Month** | Runs free on **Render**, **Neon**, **Upstash**, and **cron-job.org**. Zero bills. |

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 🏗️ How It Fits Together

```mermaid
%%{init: {
  'theme': 'base',
  'themeVariables': {
    'background': '#0D0D0D',
    'primaryColor': '#1C1B19',
    'primaryTextColor': '#F4F2EA',
    'primaryBorderColor': '#C6EA3B',
    'lineColor': '#C92B2B',
    'secondaryColor': '#262320',
    'tertiaryColor': '#161513',
    'fontFamily': 'monospace'
  }
}}%%
flowchart TD
    subgraph Client["🎸 PHONE & WEB APP (Expo 51)"]
        APP["Saarang App (Android / iOS / Web)"]
        LOCAL["Offline Phone Alarms<br/>(15m warning + end time)"]
        GSDK["1-Tap Google Sign-In"]
    end

    subgraph Cloud["⚡ SERVER (Render Free — Singapore)"]
        API["FastAPI Backend"]
        AI["Noise Check Engine"]
        AUTH["Login & Security"]
        ADMIN["Admin Tools"]
    end

    subgraph Data["🧱 MEMORY ($0 Free Tier)"]
        PG[("Neon Postgres 16<br/>(Saves bookings, blocks clashes)")]
        RD[("Upstash Redis 7<br/>(Live rooms + logout list)")]
    end

    subgraph External["🔔 EXTRAS"]
        GCAL["Google Calendar<br/>(Auto add & remove)"]
        EXPO["Push Alerts<br/>(Expo + Firebase FCM)"]
        CRON["cron-job.org<br/>(Wakes server + sends reminders)"]
    end

    APP -->|"HTTPS"| API
    GSDK -->|"Login token"| AUTH
    APP --- LOCAL
    API --- AUTH
    API --- AI
    API --- ADMIN
    API --> PG
    API --> RD
    API --> GCAL
    API --> EXPO
    CRON -->|"Pings server"| API

    classDef acid fill:#1B1E12,stroke:#C6EA3B,stroke-width:2px,color:#C6EA3B;
    classDef crimson fill:#261414,stroke:#C92B2B,stroke-width:2px,color:#F4F2EA;
    classDef cream fill:#E5DEC9,stroke:#0D0D0D,stroke-width:2px,color:#0D0D0D;
    classDef ochre fill:#241D11,stroke:#D99B26,stroke-width:2px,color:#D99B26;

    class APP,LOCAL,GSDK acid;
    class API,AI,AUTH,ADMIN crimson;
    class PG,RD cream;
    class GCAL,EXPO,CRON ochre;
```

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 🎟️ Booking a Room

```mermaid
%%{init: {
  'theme': 'base',
  'themeVariables': {
    'actorBkg': '#1A1917',
    'actorBorder': '#C6EA3B',
    'actorTextColor': '#F4F2EA',
    'signalColor': '#E5DEC9',
    'signalTextColor': '#F4F2EA',
    'noteBkgColor': '#C92B2B',
    'noteTextColor': '#F4F2EA',
    'noteBorderColor': '#F4F2EA',
    'sequenceNumberColor': '#0D0D0D',
    'labelBoxBkgColor': '#C6EA3B',
    'labelBoxBorderColor': '#0D0D0D',
    'labelTextColor': '#0D0D0D'
  }
}}%%
sequenceDiagram
    actor You as 🤘 You
    participant App as 📱 Saarang App
    participant API as ⚡ Server
    participant AI as 🧠 Noise Check
    participant DB as 🐘 Database
    participant Side as 🔔 Calendar & Push

    You->>App: Pick ticket ("Session A / Full Band")
    App->>API: Book this slot
    API->>DB: Lock bookings for a split second
    API->>DB: Check 3/day limit & blocked dates
    API->>AI: Check people count + loudness + bass clash
    AI-->>API: Best room picked!
    API->>DB: Save slot (no overlap allowed)
    DB-->>API: Saved!
    API-->>App: Stamp it "APPROVED"
    App->>App: Set offline alarms (15m left + done)
    API--)Side: Add to Calendar + send push alert
    Note over You,Side: Plug in. Play loud.
```

### Life of a Pass

```mermaid
%%{init: {
  'theme': 'base',
  'themeVariables': {
    'primaryColor': '#1C1B19',
    'primaryTextColor': '#F4F2EA',
    'primaryBorderColor': '#C6EA3B',
    'lineColor': '#C92B2B',
    'fontFamily': 'monospace'
  }
}}%%
stateDiagram-v2
    [*] --> PickTicket: Choose Session + Mode
    PickTicket --> CheckRules: Pick Time & Gear
    CheckRules --> Rejected: Full / Too Loud / Taken
    Rejected --> PickTicket: Try another time or gear
    CheckRules --> Approved: "APPROVED" Stamp
    Approved --> Warning15m: 15 mins left
    Warning15m --> TimeUp: Slot ends
    Approved --> Cancelled: Cancel early
    Warning15m --> Cancelled: Leave early
    Cancelled --> [*]: Room opens up + Calendar cleared
    TimeUp --> [*]: Pass the room to the next band
```

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 🔊 How Loud Is Too Loud? (Sound Math)

Two **60 dB** guitars do **not** make **120 dB**. (That would be a jet engine inside the jam room.)

Sound adds up on a **log scale** (real physics!):

$$L_{\text{sum}} = 10 \cdot \log_{10} \left( \sum_{i=1}^{n} \text{qty}_i \cdot 10^{\frac{L_i}{10}} \right)$$

Then we adjust for how echoey the room is:

$$L_{\text{effective}} = L_{\text{sum}} + 10 \cdot \log_{10}(\text{echo\_factor})$$

| Echo Factor | Room Feel | Sound Change |
| :---: | :--- | :---: |
| `0.2` | Quiet padded booth | **−6.99 dB** |
| `1.0` | Normal practice room | **0.00 dB** |
| `1.2` | Live echoey room | **+0.79 dB** |

> **So:** $60\text{ dB} + 60\text{ dB} = \mathbf{63.0\text{ dB}}$, never `120 dB`.

### The 4 Simple Club Rules

- **Max 3 a day:** Up to 3 active bookings per person per day (`6:00 AM – 11:00 PM` IST).
- **Room size:** No packing 15 people into a 6-person room.
- **Noise check:** Checks total loudness and warns when low/bass sounds clash.
- **No overlaps:** Postgres blocks any time clash right in the database:

```sql
CONSTRAINT no_overlapping_active_bookings EXCLUDE USING gist (
    room_id WITH =,
    booking_tsrange(booking_date, start_time, end_time) WITH &&
) WHERE (status != 'Cancelled');
```

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 🎛️ Run It Yourself (Quick Start)

### 1. Start the backend (Docker)
```bash
docker compose up -d
docker compose ps
curl -s http://localhost:8001/health | jq .
```

You should see:
```json
{
  "status": "healthy",
  "database": "connected",
  "redis": "connected",
  "timestamp": "2027-01-02T14:49:17.151885"
}
```

### 2. Start the app (Expo)
```bash
cd frontend
npm install
npm start        # Scan QR on your phone, or press 'w' for web
```

### 3. Try the API docs
Open [`http://localhost:8001/docs`](http://localhost:8001/docs) in your browser.  
Live server check: [`saraang-api.onrender.com/ready`](https://saraang-api.onrender.com/ready).

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 📡 Main API Routes

| Area | Route | What It Does |
| :--- | :--- | :--- |
| **Login** | `POST /api/auth/google` | Sign in with Rishihood Google |
| **Profile** | `GET / PATCH /api/auth/me` | View or edit your profile |
| **Rooms & Gear** | `GET /api/rooms` · `session-types` · `instruments` · `blackouts` | Get rooms, sessions, instruments & blocked times |
| **Noise Check** | `POST /api/bookings/acoustic-check` | Test loudness before booking |
| **Bookings** | `POST /api/bookings` · `GET /api/bookings` | Book a slot or list bookings |
| **Cancel** | `POST /api/bookings/{id}/cancel` | Free the room & clear Google Calendar |
| **Calendar** | `GET /api/calendar/callback` · `POST connect` · `disconnect` | Link or unlink Google Calendar |
| **Live Rooms** | `GET /api/dashboard/now-playing` · `rooms/live` | See who's playing right now |
| **Alerts** | `POST /api/users/push-token` · `GET /api/notifications` | Set up push alerts & read messages |
| **Admin** | `/api/admin/*` | Cancel slots, block rooms, change roles, view logs |
| **Health** | `GET /ready` · `/health` · `/api/policy` | Check server status & read club rules |
| **Cron** | `POST /api/internal/reminders/tick` | Secret hook that sends timed reminders |

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 🧪 Tests

Every push to `main` runs **GitHub Actions** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) with real Postgres 16, Redis 7, and a TypeScript check:

```bash
# Backend tests
docker exec saraang_backend pytest tests/test_ai_engine.py tests/test_m1_auth.py tests/test_m3_admin.py tests/test_m4_notifier.py tests/test_m5_booking_smoke.py tests/test_calendar.py tests/test_edge_cases.py -v

# Frontend type check
cd frontend && npx tsc --noEmit
```

| File | Checks |
| :--- | :--- |
| `test_ai_engine.py` | Sound math (`60 + 60 = 63 dB`), silence level, echo, limits |
| `test_m1_auth.py` | Rishihood login rules, tokens, logout, locked routes |
| `test_m3_admin.py` | Admin cancels, blocked dates, roles, logs |
| `test_m4_notifier.py` | 12-hour alert times, push sending, cleanup |
| `test_m5_booking_smoke.py` | Full booking flow on Postgres + Redis |
| `test_calendar.py` | Safe Calendar tokens & event sync |
| `test_edge_cases.py` | Hours, room limits & clash cases |

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 🚀 More Docs

- **Free hosting guide (Render + Neon + Upstash):** [`deploy/RENDER.md`](deploy/RENDER.md)
- **Self-hosted Docker guide:** [`deploy/README.md`](deploy/README.md)
- **Project checklist:** [`MILESTONES.md`](MILESTONES.md)

### Stop local Docker
```bash
docker compose down      # Stop (keeps your data)
docker compose down -v   # Stop and wipe everything
```

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center">
  <sub>Made loud for <b>Saarang Music Club — Rishihood University</b>.</sub><br/>
  <sub><i>"Play loud, leave the room clean, and cancel your slot if you're skipping."</i> ⚡</sub>
</p>
