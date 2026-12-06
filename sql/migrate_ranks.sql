-- Jednorazowa migracja na LIVING DB (Neon) — uruchom w SQL editorze
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD COLUMN IF NOT EXISTS rank_daily_at DATE;
-- role zostaje TEXT; dozwolone wartości egzekwuje API:
-- user, bronze, silver, gold, platinum, diamond, elite, vip,
-- legend, mythic, titan, nexus, moderator, admin, owner
