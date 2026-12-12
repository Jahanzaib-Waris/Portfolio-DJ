-- Audit 2026-12-12, DB-06: API roles do not need the Postgres 17 MAINTAIN privilege. Applied 2026-12-12.
-- Postgres 17 MAINTAIN (vacuum, analyze, reindex, lock) is not needed by the API roles either.
REVOKE MAINTAIN ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE MAINTAIN ON TABLES FROM anon, authenticated;
