# Saraang App Milestones

Updated: 2 January 2027

Current state: the backend is live on Render (`https://saraang-api.onrender.com`) backed by Neon PostgreSQL 16 and Upstash Redis, with CI running on every push to `main`. The Android preview APK is built via EAS with native Google Sign-In, HTTPS-backed Google Calendar OAuth, on-device exact-time reminders, and Firebase FCM configuration (`google-services.json`).

## Completed

### Backend & Security (M1, M3, M4, M5)
- [x] Production entrypoint (`production:app`) with readiness checks, explicit CORS/trusted hosts, security headers, and advisory-locked booking mutations.
- [x] Versioned SQL migrations (`backend/migrations/`) executed automatically on startup in `backend/Dockerfile.production`.
- [x] Google-only Rishihood SSO (`@rishihood.edu.in` and valid subdomains) with rotating JWT + refresh tokens and Redis revocation.
- [x] Auth lockdown across booking, profile, push-token, notification, and user-management endpoints (`GET/POST /api/users` restricted to super-admin).
- [x] Hardened Admin Panel (`admin_router.py` + `AdminScreen.tsx`): bookings overview, override cancellations, room blackouts, member role management, and audit logs.
- [x] Encrypted two-way Google Calendar sync (`google_calendar.py`) with HTTPS callback redirect (`GET /api/calendar/callback`) for Android/iOS.
- [x] IST-safe notifications and reminders via Celery (local/Docker Compose) or direct background threads (`CELERY_WORKER_ENABLED=false` on Render Free) + `/api/internal/reminders/tick` cron endpoint.
- [x] GitHub Actions CI (`.github/workflows/ci.yml`): backend pytest suite against PostgreSQL 16 + Redis 7, plus `npx tsc --noEmit`.
- [x] Public `/api/policy` endpoint with populated booking rules and privacy summary.

### Frontend & Mobile (M2, M7)
- [x] Auth hydration, secure token storage (`expo-secure-store`), bundled fonts, app icons/splash, and ErrorBoundary.
- [x] Native 1-tap Google Sign-In SDK on Android/iOS (`@react-native-google-signin/google-signin`).
- [x] Strict OAuth `state` verification on both native and web Google Calendar connect flows.
- [x] Offline on-device exact-second reminders (`localReminders.ts`) on the `rehearsal-reminders` Android channel.
- [x] Android UI polish (ticket card scaling, Member Card framing, APPROVED stamp, ascender spacing, accessibility labels, skeleton loaders).
- [x] EAS build profiles (`development`, `preview`, `production`) with consistent API URL and Google OAuth Client IDs.
- [x] Android FCM client config (`frontend/google-services.json` wired in `app.config.js`).

### Free Production Deployment (M6)
- [x] Render Free (`saraang-api`, Singapore) + Neon Free Postgres 16 + Upstash Free Redis.
- [x] `/ready` and `/health` live with connected DB and Redis; `/api/internal/reminders/tick` protected by `INTERNAL_CRON_SECRET`.
- [x] Web OAuth authorized redirect URI registered (`https://saraang-api.onrender.com/api/calendar/callback`).
- [x] Club admin account promoted and verified in-app.

## Remaining (optional / ongoing)
- [ ] Confirm Firebase FCM V1 service account key is uploaded in Expo Credentials (needed for remote background pushes when the app is closed; on-device reminders already work without it).
- [ ] Enable failure email notifications on `cron-job.org` and take periodic off-host `pg_dump` backups before major schema changes.
- [ ] Test latest preview APK on device end-to-end (Google Calendar connect/sync/disconnect + remote FCM push).
- [ ] Configure `eas.json` `submit.production` and iOS build/signing if publishing to Google Play Store / Apple App Store.
- [ ] Update `CORS_ORIGINS` on Render if deploying a hosted web frontend.
