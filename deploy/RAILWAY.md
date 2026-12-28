# Railway Deployment Guide (M6)

Region: **Southeast Asia (Singapore)** — lowest latency from Rishihood University.

## 1. Rotate Your Google Web Client Secret (Do First)
Open Google Cloud Console -> APIs & Services -> Credentials (`project=576228315050`):
1. Open the Web OAuth 2.0 Client (`576228315050-4s93n3mqto91g60tiu0keubn2mfvesm3.apps.googleusercontent.com`).
2. Add a new secret (or reset secret), copy it directly into Railway in Step 4, then delete the old secret.

## 2. Generate Fresh Production Keys (Run Locally — Do Not Paste in Chat)
```bash
# JWT_SECRET_KEY
openssl rand -hex 32

# CALENDAR_ENCRYPTION_KEY (Fernet)
python3 -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

## 3. Create the Railway Project (4 Services)
1. Go to https://railway.com -> **New Project** -> **Deploy from GitHub Repo** -> select `Kaashviw3spaces/Saraang-practice-hub` (`main`).
   - This becomes the **backend** API service (uses `railway.toml` + `backend/Dockerfile.production` automatically).
   - Set region to **Singapore**.
2. Click **+ New** -> **Database** -> **Add PostgreSQL** (Singapore).
3. Click **+ New** -> **Database** -> **Add Redis** (Singapore).
4. Click **+ New** -> **GitHub Repo** -> select `Kaashviw3spaces/Saraang-practice-hub` again for the **worker** service:
   - Rename it to `worker`.
   - Under **Settings -> Build**, keep **Dockerfile Path** = `backend/Dockerfile.production`.
   - Under **Settings -> Deploy -> Start Command**, set:
     ```
     celery -A notifier.celery_app worker --beat --loglevel=info -Q notifications --schedule=/tmp/celerybeat-schedule
     ```
   - Leave **Pre-deploy Command** empty on `worker` (only `backend` runs `migrate.py`).
   - Clear **Healthcheck Path** on `worker` (it does not serve HTTP).

## 4. Environment Variables

### `backend` service
| Key | Value |
| :--- | :--- |
| `APP_ENV` | `production` |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `REDIS_URL` | `${{Redis.REDIS_URL}}` |
| `JWT_SECRET_KEY` | `<generated hex key>` |
| `GOOGLE_CLIENT_IDS` | `576228315050-4s93n3mqto91g60tiu0keubn2mfvesm3.apps.googleusercontent.com,576228315050-k5vm4ggu8qn3c2r8h19eerd9b8hp5oqa.apps.googleusercontent.com` *(append Android ID after M7)* |
| `GOOGLE_OAUTH_CLIENT_ID` | `576228315050-4s93n3mqto91g60tiu0keubn2mfvesm3.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | `<rotated secret>` |
| `CALENDAR_ENCRYPTION_KEY` | `<generated Fernet key>` |
| `ALLOWED_HOSTS` | `<your-backend>.up.railway.app,healthcheck.railway.app,localhost,127.0.0.1` |
| `CORS_ORIGINS` | `http://localhost:8081` *(add your live web URL later if needed)* |
| `CAMPUS_TIMEZONE` | `Asia/Kolkata` |

### `worker` service
| Key | Value |
| :--- | :--- |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `REDIS_URL` | `${{Redis.REDIS_URL}}` |
| `CAMPUS_TIMEZONE` | `Asia/Kolkata` |

## 5. Generate Public HTTPS Domain & Verify
1. On `backend` -> **Settings -> Networking -> Generate Domain**.
2. Copy that domain into `ALLOWED_HOSTS` (Step 4) and redeploy.
3. Open `https://<your-backend>.up.railway.app/ready` -> expect `{"status":"ready"}`.
4. Open `https://<your-backend>.up.railway.app/api/policy` -> expect your 4 club rules JSON.

## 6. Promote Your Admin Account
After signing into the app once against the live backend, run via Railway CLI or service shell:
```bash
python promote_admin.py kaashvi.26424@nst.rishihood.edu.in
```

## 7. Update Mobile/Web App API URL
Set `EXPO_PUBLIC_API_URL=https://<your-backend>.up.railway.app` in `frontend/.env` (and later in EAS build secrets for M7).
