-- Milestone 3: Member active status, room blackouts, and admin audit logs
-- Additive and idempotent. Does not alter existing bookings, capacities, or policies.

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS room_blackouts (
    id SERIAL PRIMARY KEY,
    room_id INT REFERENCES rooms(id) ON DELETE CASCADE, -- NULL means ALL rooms blocked
    blackout_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    reason VARCHAR(200) NOT NULL,
    created_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT check_blackout_times CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_room_blackouts_date
    ON room_blackouts (blackout_date, start_time, end_time);

CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    actor_id INT REFERENCES users(id) ON DELETE SET NULL,
    actor_email VARCHAR(150),
    action VARCHAR(64) NOT NULL,
    target_type VARCHAR(40),
    target_id INT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
    ON audit_logs (created_at DESC);
