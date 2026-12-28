-- Google Calendar two-way sync (Option 2: auto-add on book, auto-delete on cancel)
-- Additive and idempotent. Stores only Fernet-encrypted refresh tokens at rest.

ALTER TABLE users ADD COLUMN IF NOT EXISTS google_calendar_refresh_token_enc TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_calendar_connected_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_calendar_email VARCHAR(150);

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS google_calendar_event_id VARCHAR(255);
