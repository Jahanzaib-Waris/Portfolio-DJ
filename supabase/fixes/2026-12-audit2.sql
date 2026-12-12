-- Second security audit (2026-12-09): DB-04, ST-03, FN-07. Idempotent.

-- DB-04: visitors keep only what the public paths use (reads on content tables, inserts on the two forms).
REVOKE INSERT, UPDATE, DELETE, REFERENCES, TRIGGER ON public.profiles, public.skills, public.blog_posts, public.projects,
    public.site_branding, public.site_theme FROM anon;
REVOKE SELECT, UPDATE, DELETE, REFERENCES, TRIGGER ON public.quote_requests, public.page_views FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon;

-- ST-03: public bucket files load by URL without a policy; the old rule only allowed listing names.
-- Admins keep read access (needed for upsert).
DROP POLICY IF EXISTS "Public read storage media" ON storage.objects;
DROP POLICY IF EXISTS "Admin read storage media" ON storage.objects;
CREATE POLICY "Admin read storage media" ON storage.objects
    FOR SELECT TO authenticated USING (bucket_id = 'media' AND (SELECT public.is_admin()));

-- FN-07: no script-type links in quote requests (NOT VALID: existing rows are not rechecked).
ALTER TABLE public.quote_requests DROP CONSTRAINT IF EXISTS quote_requests_link_scheme;
ALTER TABLE public.quote_requests ADD CONSTRAINT quote_requests_link_scheme
    CHECK (project_link !~* '^\s*(javascript|data|vbscript):') NOT VALID;
