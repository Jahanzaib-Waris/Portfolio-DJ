-- Security audit 2026-12-07: DB-05. Run once; safe to re-run. Copy of the block at the end of schema.sql.
BEGIN;

-- ==============================================================================
-- LIMITS ON PUBLIC INSERTS (quote form and page-view beacon)
-- Size limits match maxLength in EnquiryForm.jsx and the slices in trackPageView.
-- Caps are site-wide, not per visitor (no IP lookups; anything the caller sends can be
-- faked), so a flood can also block genuine enquiries until the window passes.
-- Count-then-insert can race, so treat the numbers as approximate.
-- ==============================================================================
ALTER TABLE public.quote_requests ADD COLUMN IF NOT EXISTS visitor_id TEXT DEFAULT '';

ALTER TABLE public.quote_requests DROP CONSTRAINT IF EXISTS quote_requests_lengths;
ALTER TABLE public.quote_requests ADD CONSTRAINT quote_requests_lengths CHECK (
    length(name) <= 120 AND length(email) <= 254 AND length(project_details) <= 5000 AND
    length(project_link) <= 500 AND length(service) <= 60 AND length(backend) <= 60 AND
    length(budget) <= 60 AND length(timeline) <= 60 AND length(visitor_id) <= 40
);

ALTER TABLE public.page_views DROP CONSTRAINT IF EXISTS page_views_lengths;
ALTER TABLE public.page_views ADD CONSTRAINT page_views_lengths CHECK (
    length(path) <= 300 AND length(referrer) <= 1000 AND length(slug) <= 200 AND length(session_key) <= 40
);

-- Callers may not choose id or the timestamp: a chosen id blocks later inserts, an old
-- timestamp slips past the caps.
REVOKE INSERT ON public.quote_requests, public.page_views FROM anon, authenticated;
GRANT INSERT (name, email, service, backend, budget, timeline, project_link, project_details, visitor_id)
    ON public.quote_requests TO anon, authenticated;
GRANT INSERT (path, referrer, is_blog_post, slug, session_key) ON public.page_views TO anon, authenticated;

-- SECURITY DEFINER: anon cannot read these tables, so an invoker function would count 0.
CREATE OR REPLACE FUNCTION public.cap_public_inserts()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_TABLE_NAME = 'quote_requests' THEN
        IF (SELECT count(*) FROM public.quote_requests WHERE submitted_at > now() - interval '1 hour') >= 10
           OR (SELECT count(*) FROM public.quote_requests WHERE submitted_at > now() - interval '1 day') >= 30 THEN
            RAISE EXCEPTION 'We are receiving too many enquiries right now. Please try again later.';
        END IF;
    ELSIF (SELECT count(*) FROM public.page_views WHERE created_at > now() - interval '1 hour') >= 300
          OR (SELECT count(*) FROM public.page_views WHERE created_at > now() - interval '1 day') >= 1500 THEN
        RETURN NULL;  -- drop the view silently
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.cap_public_inserts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_cap_quote_requests ON public.quote_requests;
CREATE TRIGGER trg_cap_quote_requests BEFORE INSERT ON public.quote_requests
    FOR EACH ROW EXECUTE FUNCTION public.cap_public_inserts();
DROP TRIGGER IF EXISTS trg_cap_page_views ON public.page_views;
CREATE TRIGGER trg_cap_page_views BEFORE INSERT ON public.page_views
    FOR EACH ROW EXECUTE FUNCTION public.cap_public_inserts();

COMMIT;
