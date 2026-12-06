-- Odpal NA ŻYWEJ BAZIE (Neon SQL Editor) zanim testujesz Nadaj rangę
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD COLUMN IF NOT EXISTS rank_daily_at DATE;
-- role jest TEXT; dozwolone wartości egzekwuje API (user..nexus, moderator, admin, owner)
