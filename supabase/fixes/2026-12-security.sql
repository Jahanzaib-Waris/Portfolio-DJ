-- Security audit 2026-12-07: DB-01, DB-02, DB-03, DB-04, DB-06, DB-07, ST-01. Run once; safe to re-run.
-- FIRST give the admin user the claim, then sign out and in again:
--   UPDATE auth.users SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'
--   WHERE email = '<admin email>';
BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE raw_app_meta_data ->> 'role' = 'admin') THEN
        RAISE EXCEPTION 'No admin user has app_metadata.role = admin. Applying this would lock you out.';
    END IF;
END $$;

-- Admin = a user whose app_metadata.role is 'admin'. app_metadata can only be set server-side.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE
SET search_path = ''
AS $$ SELECT COALESCE(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', false) $$;

DROP POLICY IF EXISTS "Admin profiles all" ON public.profiles;
DROP POLICY IF EXISTS "Admin profiles insert" ON public.profiles;
CREATE POLICY "Admin profiles insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin profiles update" ON public.profiles;
CREATE POLICY "Admin profiles update" ON public.profiles FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin profiles delete" ON public.profiles;
CREATE POLICY "Admin profiles delete" ON public.profiles FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin skills all" ON public.skills;
DROP POLICY IF EXISTS "Admin skills insert" ON public.skills;
CREATE POLICY "Admin skills insert" ON public.skills FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin skills update" ON public.skills;
CREATE POLICY "Admin skills update" ON public.skills FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin skills delete" ON public.skills;
CREATE POLICY "Admin skills delete" ON public.skills FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin blog posts all" ON public.blog_posts;
DROP POLICY IF EXISTS "Admin blog_posts select" ON public.blog_posts;
CREATE POLICY "Admin blog_posts select" ON public.blog_posts FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin blog_posts insert" ON public.blog_posts;
CREATE POLICY "Admin blog_posts insert" ON public.blog_posts FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin blog_posts update" ON public.blog_posts;
CREATE POLICY "Admin blog_posts update" ON public.blog_posts FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin blog_posts delete" ON public.blog_posts;
CREATE POLICY "Admin blog_posts delete" ON public.blog_posts FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin projects all" ON public.projects;
DROP POLICY IF EXISTS "Admin projects insert" ON public.projects;
CREATE POLICY "Admin projects insert" ON public.projects FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin projects update" ON public.projects;
CREATE POLICY "Admin projects update" ON public.projects FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin projects delete" ON public.projects;
CREATE POLICY "Admin projects delete" ON public.projects FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin branding all" ON public.site_branding;
DROP POLICY IF EXISTS "Admin site_branding insert" ON public.site_branding;
CREATE POLICY "Admin site_branding insert" ON public.site_branding FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin site_branding update" ON public.site_branding;
CREATE POLICY "Admin site_branding update" ON public.site_branding FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin site_branding delete" ON public.site_branding;
CREATE POLICY "Admin site_branding delete" ON public.site_branding FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin theme all" ON public.site_theme;
DROP POLICY IF EXISTS "Admin site_theme insert" ON public.site_theme;
CREATE POLICY "Admin site_theme insert" ON public.site_theme FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin site_theme update" ON public.site_theme;
CREATE POLICY "Admin site_theme update" ON public.site_theme FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin site_theme delete" ON public.site_theme;
CREATE POLICY "Admin site_theme delete" ON public.site_theme FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin crm_leads all" ON public.crm_leads;
DROP POLICY IF EXISTS "Admin crm_leads select" ON public.crm_leads;
CREATE POLICY "Admin crm_leads select" ON public.crm_leads FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin crm_leads insert" ON public.crm_leads;
CREATE POLICY "Admin crm_leads insert" ON public.crm_leads FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin crm_leads update" ON public.crm_leads;
CREATE POLICY "Admin crm_leads update" ON public.crm_leads FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin crm_leads delete" ON public.crm_leads;
CREATE POLICY "Admin crm_leads delete" ON public.crm_leads FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin crm_activities all" ON public.crm_activities;
DROP POLICY IF EXISTS "Admin crm_activities select" ON public.crm_activities;
CREATE POLICY "Admin crm_activities select" ON public.crm_activities FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin crm_activities insert" ON public.crm_activities;
CREATE POLICY "Admin crm_activities insert" ON public.crm_activities FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin crm_activities update" ON public.crm_activities;
CREATE POLICY "Admin crm_activities update" ON public.crm_activities FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin crm_activities delete" ON public.crm_activities;
CREATE POLICY "Admin crm_activities delete" ON public.crm_activities FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Public blog posts read published" ON public.blog_posts;
CREATE POLICY "Public blog posts read published" ON public.blog_posts
    FOR SELECT USING (is_published = true AND published_date <= CURRENT_DATE);

DROP POLICY IF EXISTS "Admin quotes read" ON public.quote_requests;
CREATE POLICY "Admin quotes read" ON public.quote_requests FOR SELECT TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin quotes update" ON public.quote_requests;
CREATE POLICY "Admin quotes update" ON public.quote_requests FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin quotes delete" ON public.quote_requests;
CREATE POLICY "Admin quotes delete" ON public.quote_requests FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin page views read" ON public.page_views;
CREATE POLICY "Admin page views read" ON public.page_views FOR SELECT TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin radar_items all" ON public.radar_items;
DROP POLICY IF EXISTS "Admin radar_items select" ON public.radar_items;
CREATE POLICY "Admin radar_items select" ON public.radar_items FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin radar_items insert" ON public.radar_items;
CREATE POLICY "Admin radar_items insert" ON public.radar_items FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin radar_items update" ON public.radar_items;
CREATE POLICY "Admin radar_items update" ON public.radar_items FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin radar_items delete" ON public.radar_items;
CREATE POLICY "Admin radar_items delete" ON public.radar_items FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin visitor_links all" ON public.visitor_links;
DROP POLICY IF EXISTS "Admin visitor_links select" ON public.visitor_links;
CREATE POLICY "Admin visitor_links select" ON public.visitor_links FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin visitor_links insert" ON public.visitor_links;
CREATE POLICY "Admin visitor_links insert" ON public.visitor_links FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin visitor_links update" ON public.visitor_links;
CREATE POLICY "Admin visitor_links update" ON public.visitor_links FOR UPDATE TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
DROP POLICY IF EXISTS "Admin visitor_links delete" ON public.visitor_links;
CREATE POLICY "Admin visitor_links delete" ON public.visitor_links FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin media upload (relaxed)" ON storage.objects;
DROP POLICY IF EXISTS "Admin media update (relaxed)" ON storage.objects;

DROP POLICY IF EXISTS "Admin upload storage media" ON storage.objects;
CREATE POLICY "Admin upload storage media" ON storage.objects
    FOR INSERT TO authenticated WITH CHECK (bucket_id = 'media' AND (SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin update storage media" ON storage.objects;
CREATE POLICY "Admin update storage media" ON storage.objects
    FOR UPDATE TO authenticated USING (bucket_id = 'media' AND (SELECT public.is_admin())) WITH CHECK (bucket_id = 'media' AND (SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admin delete storage media" ON storage.objects;
CREATE POLICY "Admin delete storage media" ON storage.objects
    FOR DELETE TO authenticated USING (bucket_id = 'media' AND (SELECT public.is_admin()));

CREATE OR REPLACE FUNCTION public.get_analytics_summary(days INT DEFAULT 30)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cutoff TIMESTAMPTZ;
    v_total_views BIGINT;
    v_total_visitors BIGINT;
    v_series JSONB;
    v_top_pages JSONB;
    v_top_posts JSONB;
    v_top_referrers JSONB;
    v_quotes_trend JSONB;
BEGIN
    -- Only allow admin calls
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    days := GREATEST(1, LEAST(days, 365));
    v_cutoff := TIMEZONE('utc', NOW()) - (days || ' days')::INTERVAL;

    -- Total views & unique visitors
    SELECT COUNT(*), COUNT(DISTINCT session_key)
    INTO v_total_views, v_total_visitors
    FROM public.page_views
    WHERE created_at >= v_cutoff;

    -- Daily views series
    SELECT COALESCE(JSONB_AGG(JSONB_BUILD_OBJECT('day', to_char(d, 'YYYY-MM-DD'), 'count', c)), '[]'::JSONB)
    INTO v_series
    FROM (
        SELECT DATE_TRUNC('day', created_at) AS d, COUNT(*) AS c
        FROM public.page_views
        WHERE created_at >= v_cutoff
        GROUP BY d
        ORDER BY d
    ) s;

    -- Top 10 pages
    SELECT COALESCE(JSONB_AGG(JSONB_BUILD_OBJECT('path', path, 'count', c)), '[]'::JSONB)
    INTO v_top_pages
    FROM (
        SELECT path, COUNT(*) AS c
        FROM public.page_views
        WHERE created_at >= v_cutoff
        GROUP BY path
        ORDER BY c DESC
        LIMIT 10
    ) p;

    -- Top 10 blog posts
    SELECT COALESCE(JSONB_AGG(JSONB_BUILD_OBJECT('slug', sub.slug, 'title', COALESCE(bp.title, sub.slug), 'count', sub.c)), '[]'::JSONB)
    INTO v_top_posts
    FROM (
        SELECT slug, COUNT(*) AS c
        FROM public.page_views
        WHERE created_at >= v_cutoff AND is_blog_post = true AND slug <> ''
        GROUP BY slug
        ORDER BY c DESC
        LIMIT 10
    ) sub
    LEFT JOIN public.blog_posts bp ON bp.slug = sub.slug;

    -- Top 10 referrers
    SELECT COALESCE(JSONB_AGG(JSONB_BUILD_OBJECT('referrer', referrer, 'count', c)), '[]'::JSONB)
    INTO v_top_referrers
    FROM (
        SELECT referrer, COUNT(*) AS c
        FROM public.page_views
        WHERE created_at >= v_cutoff AND referrer <> ''
        GROUP BY referrer
        ORDER BY c DESC
        LIMIT 10
    ) r;

    -- Quotes trend
    SELECT COALESCE(JSONB_AGG(JSONB_BUILD_OBJECT('day', to_char(d, 'YYYY-MM-DD'), 'count', c)), '[]'::JSONB)
    INTO v_quotes_trend
    FROM (
        SELECT DATE_TRUNC('day', submitted_at) AS d, COUNT(*) AS c
        FROM public.quote_requests
        WHERE submitted_at >= v_cutoff
        GROUP BY d
        ORDER BY d
    ) q;

    RETURN JSONB_BUILD_OBJECT(
        'days', days,
        'total_views', v_total_views,
        'total_visitors', v_total_visitors,
        'series', v_series,
        'top_pages', v_top_pages,
        'top_posts', v_top_posts,
        'top_referrers', v_top_referrers,
        'quotes_trend', v_quotes_trend
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_analytics_summary(INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_analytics_summary(INT) TO authenticated;

CREATE OR REPLACE FUNCTION public.cleanup_old_page_views(retention_days INT DEFAULT 90)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_deleted BIGINT;
    v_cutoff TIMESTAMPTZ;
    v_linked_cutoff TIMESTAMPTZ;
BEGIN
    IF auth.role() = 'anon' OR (auth.role() = 'authenticated' AND NOT public.is_admin()) THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    retention_days := GREATEST(7, LEAST(retention_days, 365));
    v_cutoff := TIMEZONE('utc', NOW()) - (retention_days || ' days')::INTERVAL;
    v_linked_cutoff := TIMEZONE('utc', NOW()) - INTERVAL '365 days';

    DELETE FROM public.page_views
    WHERE created_at < v_cutoff
      AND (
          session_key NOT IN (SELECT visitor_id FROM public.visitor_links)
          OR created_at < v_linked_cutoff
      );

    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_quote_insert() FROM PUBLIC, anon, authenticated;

-- RLS does not filter TRUNCATE, and anon has no business in the private tables.
REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE TRUNCATE ON TABLES FROM anon, authenticated;

REVOKE ALL ON public.crm_leads, public.crm_activities, public.radar_items, public.visitor_links FROM anon;

COMMIT;
