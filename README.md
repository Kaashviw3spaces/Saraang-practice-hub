<p align="center">
  <img src="docs/assets/banner.svg" alt="Saarang Practice Hub — Come As You Are, Book Before Someone Else Plugs In" width="100%" />
</p>

<p align="center">
  <a href="https://saraang-api.onrender.com/ready"><img src="https://img.shields.io/badge/LIVE_API-ON_AIR-B9DC35?style=flat-square&labelColor=0C0B0A&logo=render&logoColor=B9DC35" alt="Live API Status" /></a>
  <img src="https://img.shields.io/badge/FASTAPI-BACKEND-B52626?style=flat-square&labelColor=0C0B0A&logo=fastapi&logoColor=E4DAC0" alt="FastAPI" />
  <img src="https://img.shields.io/badge/EXPO_51-MOBILE_APP-D8CEB4?style=flat-square&labelColor=0C0B0A&logo=expo&logoColor=D8CEB4" alt="Expo React Native" />
  <img src="https://img.shields.io/badge/POSTGRES_16-NO_CLASHES-C48B22?style=flat-square&labelColor=0C0B0A&logo=postgresql&logoColor=C48B22" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/REDIS_7-LIVE_ROOMS-B52626?style=flat-square&labelColor=0C0B0A&logo=redis&logoColor=B52626" alt="Redis 7" />
  <img src="https://img.shields.io/badge/GOOGLE_LOGIN-RISHIHOOD_ONLY-B9DC35?style=flat-square&labelColor=0C0B0A&logo=google&logoColor=B9DC35" alt="Google SSO" />
</p>

<pre align="center">
  ========================================================================
   SAARANG MUSIC CLUB  //  RISHIHOOD UNIVERSITY  //  BOOTLEG ZINE VOL. 01
      "For those about to book — we salute you. Now turn it up."
  ========================================================================
</pre>

<p align="center">
  <a href="#-inside-the-app"><code>[ PHOTOS ]</code></a> &nbsp;
  <a href="#-side-a--what-it-does"><code>[ SIDE A ]</code></a> &nbsp;
  <a href="#-how-it-works"><code>[ WIRING ]</code></a> &nbsp;
  <a href="#-booking-a-room"><code>[ FLOW ]</code></a> &nbsp;
  <a href="#-how-loud-is-too-loud"><code>[ LOUDNESS ]</code></a> &nbsp;
  <a href="#-side-b--run-it-yourself"><code>[ SIDE B ]</code></a>
</p>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 🎸 WHY WE BUILT THIS

Every college music club knows this fight:

> *"Bro, I booked the room on WhatsApp!"*  
> *"Bro, nobody reads WhatsApp. Also there are already two drummers in here."*

**Saarang Practice Hub** ends that mess.

Log in with your **Rishihood Google account**, tear off a **worn-out ticket pass**, and pick what you're playing. The app checks the noise, picks the right room for you, and makes sure **no two bands get the same slot**.

```text
HOUSE COLORS //  #0C0B0A STAGE BLACK  |  #E4DAC0 OLD PAPER  |  #B9DC35 NEON LIME  |  #B52626 STAMP RED
```

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 📸 INSIDE THE APP

Raw Android shots straight off the phone. Built like torn gig posters taped to the jam-room door.

<table>
  <tr>
    <td align="center" width="25%">
      <img src="docs/screenshots/book-slot.jpg" alt="Book Your Slot screen with Session A and Session B tickets" width="100%" /><br/>
      <b><code>[ 01 ]</code> PICK A TICKET</b><br/>
      <sub>Torn <code>SESSION A</code> &amp; <code>SESSION B</code> stubs with zine collage art.</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/booking-wizard.jpg" alt="Booking Wizard showing APPROVED stamp and practice modes" width="100%" /><br/>
      <b><code>[ 02 ]</code> STAMPED <code>APPROVED</code></b><br/>
      <sub>Solo, Group, or Full Band. Rules check themselves.</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/my-passes.jpg" alt="My Rehearsals screen showing 0/3 daily limit" width="100%" /><br/>
      <b><code>[ 03 ]</code> MY PASSES</b><br/>
      <sub>Your <b>3/day</b> limit, upcoming slots &amp; old passes.</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/profile-card.jpg" alt="Member Profile card with guitarist silhouette" width="100%" /><br/>
      <b><code>[ 04 ]</code> BAND ID CARD</b><br/>
      <sub>Verified <code>#SRG-1</code> pass, gear tags &amp; Calendar sync.</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 📼 SIDE A // WHAT IT DOES

| Track | Cut | In Plain English |
| :---: | :--- | :--- |
| **A1** | **Rishihood Google Login** | Only `@rishihood.edu.in` emails get in. One tap on mobile. No gatecrashers. |
| **A2** | **Auto Room Pick** | Stop arguing over rooms. Pick your session &amp; gear — the app finds a free room that fits. |
| **A3** | **Smart Noise Check** | Adds loudness the real way, checks room echo, and catches muddy bass clashes. |
| **A4** | **No Double Bookings** | Two bands tap **Book** at the same second? Only one gets it. Cancel and it opens right away. |
| **A5** | **Google Calendar Sync** | Link once. New slots drop onto your calendar. Cancelled ones vanish. |
| **A6** | **Loud Reminders** | Phone alarms hit **15 min before end** &amp; **at end time** — even offline. Plus cloud pushes. |
| **A7** | **Admin Control Room** | Leads see all bookings, cancel slots, block rooms for fests/repairs &amp; edit roles. |
| **A8** | **$0 / Month Stack** | Free on **Render**, **Neon**, **Upstash**, and **cron-job.org**. Zero bills. |

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 🔌 HOW IT WORKS

```mermaid
%%{init: {
  'theme': 'base',
  'themeVariables': {
    'background': '#0C0B0A',
    'primaryColor': '#171512',
    'primaryTextColor': '#E4DAC0',
    'primaryBorderColor': '#B9DC35',
    'lineColor': '#B52626',
    'secondaryColor': '#211E1A',
    'tertiaryColor': '#13110F',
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

    classDef acid fill:#1A1D11,stroke:#B9DC35,stroke-width:2px,color:#B9DC35;
    classDef crimson fill:#251212,stroke:#B52626,stroke-width:2px,color:#E4DAC0;
    classDef cream fill:#DDD4BB,stroke:#0C0B0A,stroke-width:2px,color:#0C0B0A;
    classDef ochre fill:#221B10,stroke:#C48B22,stroke-width:2px,color:#C48B22;

    class APP,LOCAL,GSDK acid;
    class API,AI,AUTH,ADMIN crimson;
    class PG,RD cream;
    class GCAL,EXPO,CRON ochre;
```

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 🎟️ BOOKING A ROOM

```mermaid
%%{init: {
  'theme': 'base',
  'themeVariables': {
    'actorBkg': '#171512',
    'actorBorder': '#B9DC35',
    'actorTextColor': '#E4DAC0',
    'signalColor': '#D8CEB4',
    'signalTextColor': '#E4DAC0',
    'noteBkgColor': '#B52626',
    'noteTextColor': '#EDE6D3',
    'noteBorderColor': '#E4DAC0',
    'sequenceNumberColor': '#0C0B0A',
    'labelBoxBkgColor': '#B9DC35',
    'labelBoxBorderColor': '#0C0B0A',
    'labelTextColor': '#0C0B0A'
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

### LIFE OF A PASS

```mermaid
%%{init: {
  'theme': 'base',
  'themeVariables': {
    'primaryColor': '#171512',
    'primaryTextColor': '#E4DAC0',
    'primaryBorderColor': '#B9DC35',
    'lineColor': '#B52626',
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

## 🔊 HOW LOUD IS TOO LOUD?

Two **60 dB** guitars do **not** make **120 dB**. (That would be a jet engine inside the jam room.)

Real sound adds up on a **log scale**:

$$L_{\text{sum}} = 10 \cdot \log_{10} \left( \sum_{i=1}^{n} \text{qty}_i \cdot 10^{\frac{L_i}{10}} \right)$$

Then we adjust for how echoey the room is:

$$L_{\text{effective}} = L_{\text{sum}} + 10 \cdot \log_{10}(\text{echo\_factor})$$

| Echo Factor | Room Feel | Sound Change |
| :---: | :--- | :---: |
| `0.2` | Quiet padded booth | **−6.99 dB** |
| `1.0` | Normal practice room | **0.00 dB** |
| `1.2` | Live echoey room | **+0.79 dB** |

> **So:** $60\text{ dB} + 60\text{ dB} = \mathbf{63.0\text{ dB}}$, never `120 dB`.

### THE 4 HOUSE RULES

```text
[1] MAX 3 A DAY   :: Up to 3 active bookings per person per day (6:00 AM - 11:00 PM IST).
[2] NO PACKING    :: Stay under the room & session people limit.
[3] NOISE CHECK   :: Checks total loudness & warns when low/bass sounds clash.
[4] NO OVERLAPS   :: Postgres blocks any time clash right inside the database.
```

```sql
CONSTRAINT no_overlapping_active_bookings EXCLUDE USING gist (
    room_id WITH =,
    booking_tsrange(booking_date, start_time, end_time) WITH &&
) WHERE (status != 'Cancelled');
```

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 📼 SIDE B // RUN IT YOURSELF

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

### 3. Open the API docs
Local: [`http://localhost:8001/docs`](http://localhost:8001/docs) &nbsp;|&nbsp; Live server: [`saraang-api.onrender.com/ready`](https://saraang-api.onrender.com/ready)

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 📡 MAIN API ROUTES

| Area | Route | What It Does |
| :--- | :--- | :--- |
| **Login** | `POST /api/auth/google` | Sign in with Rishihood Google |
| **Profile** | `GET / PATCH /api/auth/me` | View or edit your profile |
| **Rooms & Gear** | `GET /api/rooms` · `session-types` · `instruments` · `blackouts` | Get rooms, sessions, gear &amp; blocked times |
| **Noise Check** | `POST /api/bookings/acoustic-check` | Test loudness before booking |
| **Bookings** | `POST /api/bookings` · `GET /api/bookings` | Book a slot or list bookings |
| **Cancel** | `POST /api/bookings/{id}/cancel` | Free the room &amp; clear Google Calendar |
| **Calendar** | `GET /api/calendar/callback` · `POST connect` · `disconnect` | Link or unlink Google Calendar |
| **Live Rooms** | `GET /api/dashboard/now-playing` · `rooms/live` | See who's playing right now |
| **Alerts** | `POST /api/users/push-token` · `GET /api/notifications` | Set up push alerts &amp; read messages |
| **Admin** | `/api/admin/*` | Cancel slots, block rooms, change roles, view logs |
| **Health** | `GET /ready` · `/health` · `/api/policy` | Check server status &amp; read club rules |
| **Cron** | `POST /api/internal/reminders/tick` | Secret hook that sends timed reminders |

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 🧪 SOUNDCHECK (TESTS)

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
| `test_calendar.py` | Safe Calendar tokens &amp; event sync |
| `test_edge_cases.py` | Hours, room limits &amp; clash cases |

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

## 📄 LINER NOTES

- **Free hosting guide (Render + Neon + Upstash):** [`deploy/RENDER.md`](deploy/RENDER.md)
- **Self-hosted Docker guide:** [`deploy/README.md`](deploy/README.md)
- **Project checklist:** [`MILESTONES.md`](MILESTONES.md)

```bash
docker compose down      # Stop local Docker (keeps data)
docker compose down -v   # Stop and wipe everything
```

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<pre align="center">
  PLAY LOUD. LEAVE THE ROOM CLEAN. CANCEL IF YOU SKIP.
  SAARANG MUSIC CLUB  //  RISHIHOOD UNIVERSITY  //  END OF TAPE
</pre>
