-- SHUFFLE schema — ranks global (Postgres / Neon)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username      TEXT NOT NULL,
  username_lc   TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  email         TEXT,
  balance       NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  role          TEXT NOT NULL DEFAULT 'user',
  banned        BOOLEAN NOT NULL DEFAULT FALSE,
  ban_reason    TEXT,
  rank_daily_at DATE,
  last_seen_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- widen role for rank ladder (drop old user/admin-only check if present)
DO $$
BEGIN
  ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
EXCEPTION WHEN undefined_object THEN
  NULL;
END $$;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS rank_daily_at DATE;

CREATE TABLE IF NOT EXISTS promo_codes (
  code        TEXT PRIMARY KEY,
  amount      NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  max_uses    INT,
  used_count  INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS promo_redemptions (
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code         TEXT NOT NULL REFERENCES promo_codes(code),
  redeemed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, code)
);

CREATE TABLE IF NOT EXISTS rounds (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game        TEXT NOT NULL,
  bet         NUMERIC(14, 2) NOT NULL,
  payout      NUMERIC(14, 2) NOT NULL DEFAULT 0,
  meta        JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS rounds_user_created ON rounds(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_actions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id    UUID NOT NULL REFERENCES users(id),
  action      TEXT NOT NULL,
  target_id   UUID,
  meta        JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO promo_codes (code, amount, active) VALUES
  ('SHUFFLE100', 100, TRUE),
  ('WELCOME50', 50, TRUE),
  ('START25', 25, TRUE),
  ('VIP500', 500, TRUE),
  ('BONUS200', 200, TRUE),
  ('TEST10', 10, TRUE),
  ('MEGA1000', 1000, TRUE)
ON CONFLICT (code) DO NOTHING;
