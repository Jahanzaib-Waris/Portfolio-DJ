# Deployment Guide

Stack: **Firebase Hosting** (React SPA) + **Supabase** (Postgres, Auth, Storage, Edge Functions).

There is no application server. The browser talks to Supabase directly with the public anon key, and Row Level Security decides what each caller may do. The legacy Django app in `backend/` is not part of deployment (see `docs/ARCHITECTURE.md` §1).

> **Never paste real credentials into this file or any tracked file.** The Supabase **anon** key is designed to be public, but the **service-role** key, database password, and any third-party API keys must never be committed or placed in `frontend/.env`.

## 1. Create the Supabase project

1. Create a project at [supabase.com](https://supabase.com) and note the **Project URL** and **anon key** (Project Settings → API).
2. **Schema:** SQL Editor → paste and run `supabase/schema.sql`. It is idempotent (`IF NOT EXISTS`, `DROP POLICY IF EXISTS`, `ON CONFLICT DO NOTHING`), so re-running after edits is safe. It creates the tables, RLS policies, the public-read `media` storage bucket and its write policies, the analytics RPCs, the CRM tables, and seed rows (branding, theme, starter posts).
3. **Optional content:** run `supabase/seed_scheduled_blogs.sql` for the dated editorial-calendar posts.
4. **Admin user:** Authentication → Users → Add user (email + password). This is the account you sign into `/admin` with.
5. **Admin role:** in the SQL Editor run the statement below with the admin's email, then sign out and in. Policies and functions ignore signed-in users without it.
   ```sql
   update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}' where email = '<admin email>';
   ```
6. **Disable public sign-ups:** Authentication → Sign In / Providers → turn off "Allow new users to sign up".

## 2. Deploy the Edge Functions

`quote-submit` (public form, `verify_jwt = true` with the anon key) needs the `TURNSTILE_SECRET_KEY` secret, and the site build needs `VITE_TURNSTILE_SITE_KEY` in `frontend/.env`. Deploy order when changing it: function, secret, site, then `supabase/fixes/2026-12-turnstile.sql`. The proxy function `apollo-proxy` has `verify_jwt = true` (see `supabase/config.toml`) and requires the admin user. Its key is the `APOLLO_API_KEY` secret (`supabase secrets set APOLLO_API_KEY=... --project-ref <project-ref>`). `quote-notify` and `radar-ingest` are set up in their own sections below.

```bash
supabase login
supabase functions deploy apollo-proxy --project-ref <project-ref>
```

The current project ref is `fbeegpzrbocqgyxeqqtc`. The functions need no secrets of their own: they use the auto-provided `SUPABASE_URL` / `SUPABASE_ANON_KEY` to verify the caller, and third-party keys arrive per-request from the admin's browser.

## 3. Configure and build the frontend

```bash
cd frontend
cp .env.example .env
```

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
VITE_TURNSTILE_SITE_KEY=<site key>          # required: the quote form fails without it
VITE_GA_MEASUREMENT_ID=<G-XXXXXXXXXX>       # empty keeps Google Analytics off
```

```bash
npm install
npm run lint
npm run build          # outputs frontend/dist
```

Vite inlines `VITE_*` values at build time, so rebuild after changing them.

## 4. Deploy to Firebase Hosting

`firebase.json` serves `frontend/dist`, rewrites every path to `/index.html` (SPA routing), and sets long-lived immutable caching on js/css/font files. The Firebase project is `jerry-dev-studio` (`.firebaserc`).

```bash
firebase login
firebase deploy --only hosting --project jerry-dev-studio
# or: npx -y firebase-tools deploy --only hosting --project jerry-dev-studio
```

Live at https://jerry-dev-studio.web.app/.

## 5. Populate content

Sign in at `/admin/login` with the admin user from step 1.4, then fill in Profile, Skills, Projects, Blog posts, Branding and Theme. Uploads go to the `media` bucket.

Open `/admin/settings/integrations` and press Test Connection to check the Apollo secret. The AI engine choice is the only setting kept in that browser.

## 6. Verify end to end

Run `docs/QUICK-TEST.md` against the live site. Key signals:

- Home loads real profile/projects (confirms anon reads + RLS read policies).
- The quote form submits and the row appears in `/admin/quotes` (confirms the anon INSERT policy).
- A future-dated post is **not** visible on `/blogs` while signed out (confirms the scheduling RLS).
- Image upload in the admin works (confirms the storage policies).
- Pitch generation / Apollo enrichment return results rather than 401 (confirms the Edge Functions and JWT).

## 7. Quote alerts and auto-reply (optional)

The `quote-notify` Edge Function emails you (and/or posts to a chat webhook) when someone submits the quote form, creates the CRM lead automatically, and can send the submitter a short acknowledgement. It is called by a database trigger, not by browsers.

1. Choose an email provider. The function uses [Resend](https://resend.com) (HTTP API); verify a sending domain there so `FROM_EMAIL` can be on your own domain. Skip this step if you only want a chat webhook.
2. Set the function's secrets:
   ```bash
   supabase secrets set --project-ref <project-ref> \
     QUOTE_WEBHOOK_SECRET=<long random string> \
     RESEND_API_KEY=<key> NOTIFY_EMAIL=<where alerts go> \
     FROM_EMAIL="Jerry Dev Studio <hello@yourdomain.com>" \
     AUTO_REPLY=true            # omit to disable the submitter acknowledgement
   # optional: NOTIFY_WEBHOOK_URL=<Slack/Discord incoming webhook>
   ```
3. Deploy it: `supabase functions deploy quote-notify --project-ref <project-ref>` (`verify_jwt = false` is set in `config.toml`; the function authenticates the trigger with the `x-webhook-secret` header instead).
4. In the SQL Editor create the two Vault secrets named in `supabase/quote_notify.sql` (`project_url` and `quote_webhook_secret`, the latter equal to `QUOTE_WEBHOOK_SECRET`), then run that file to create the trigger.
5. Submit a test quote and check the function logs (Dashboard → Edge Functions → quote-notify → Logs). A failed notification never blocks the submission.

Abuse note: the quote form is public, so the auto-reply is limited to one per email address per 24 hours and 20 per hour overall, and never repeats what the submitter typed. If you see misuse, set `AUTO_REPLY` off.

## 8. Server-side Client Radar (optional, recommended)

By default Client Radar fetches posts live in your browser. This step makes the server fetch them daily, store them (with history and a dismissed/imported status shared across devices), and email you a digest of new contract-fit posts.

1. **Create the tables.** Run `supabase/radar.sql` in the SQL Editor. It adds the `radar_items` table and a `source_url` column on `crm_leads`. Idempotent.
2. **Set secrets** for the function (the email ones are only needed for the digest, and are the same as in §7):
   ```bash
   supabase secrets set --project-ref <project-ref> \
     RADAR_CRON_SECRET=<long random string> \
     RESEND_API_KEY=<key> NOTIFY_EMAIL=<where the digest goes> \
     FROM_EMAIL="Jerry Dev Studio <hello@yourdomain.com>"
   # optional: NOTIFY_WEBHOOK_URL=<Slack/Discord webhook>  DIGEST_MIN_SCORE=65
   ```
3. **Deploy:** `supabase functions deploy radar-ingest --project-ref <project-ref>`. The function imports shared code from `supabase/functions/_shared/radar/`, which the CLI bundles automatically.
4. **Run it once** from Client Radar → "Refresh Feeds" (signed in as admin). The page header changes from "Live results fetched in your browser" to "Stored results, last fetched …". Check the function logs if it doesn't.
5. **Schedule it.** Create the Vault secrets named in `supabase/radar_cron.sql` (`project_url`, and `radar_cron_secret` equal to `RADAR_CRON_SECRET`), then run that file. It schedules a daily run at 03:00 UTC (08:00 in Pakistan); edit the cron expression to change it. List jobs with `select * from cron.job;` and their results with `select * from cron.job_run_details order by start_time desc limit 5;`.

Until step 1 is done, Client Radar keeps working in live mode, so the order above is safe. The digest includes only posts that are new, not full-time-only, and scoring at least `DIGEST_MIN_SCORE`, and each post is emailed once. Posts you never act on are deleted after 45 days without being seen again; dismissed and imported posts are kept.

## 9. Visitor linking and privacy (optional)

Lets you see what a known contact did on the site: pages they read before sending the quote form, and visits after they open a tracked link in one of your pitches. See `docs/ARCHITECTURE.md` (Visitor linking) and the public `/privacy` page.

1. **Apply the database changes:** run `supabase/visitors.sql` (idempotent). It adds `quote_requests.visitor_id`, `crm_leads.track_token` (every existing lead gets one), the admin-only `visitor_links` table, the `link_visitor` function used by tracked links, an updated `cleanup_old_page_views` (linked visitors keep 365 days), and a weekly `pg_cron` job (Sundays 03:30 UTC) that runs it.
2. **Redeploy the quote function** so the Discord alert includes browsing history and the visitor is linked: `supabase functions deploy quote-notify --project-ref <project-ref> --use-api`.
3. **Deploy the frontend** (`firebase deploy --only hosting`). The app works before step 1 (it falls back to sending the quote without a visitor ID and shows "Visit tracking isn't set up yet"), but the privacy page states a 90-day / 12-month retention, so apply step 1 **before** the frontend goes live.
4. Re-read `/privacy` and adjust it to your situation. Privacy law differs by country, and the notice is a plain-language draft, not legal advice.

## Current production state (checked 2026-12-13)

- Deployed functions: `quote-submit`, `quote-notify`, `radar-ingest`, `apollo-proxy`. `ai-proxy` was deleted.
- Turnstile is on: `fixes/2026-12-turnstile.sql` applied (visitors cannot insert into `quote_requests`) and `TURNSTILE_SECRET_KEY` set. A frontend build needs `VITE_TURNSTILE_SITE_KEY` in `frontend/.env`.
- `fixes/2026-12-revoke-maintain.sql` is applied (no `MAINTAIN` grant for `anon` or `authenticated`).
- A read-only database role `audit_readonly` exists for security audits; its connection string is in `~/.config/claude-env/` on the main dev machine, never in the repo.
- Google Analytics 4 is live, behind the consent banner (see Notes).

- Security fixes applied 2026-12-07: `fixes/2026-12-security.sql`; all four functions and the site redeployed; public sign-up is **off**; the one admin user has `app_metadata.role = admin`.
- Public insert limits applied 2026-12-07 (`fixes/2026-12-public-insert-limits.sql`) and the site redeployed: length limits, site-wide caps, and visitors cannot set `id` or timestamps.
- Upload limits applied 2026-12-07 (`fixes/2026-12-upload-limits.sql`): `media` takes 10 MB per file, images and PDF only.
- Project `fbeegpzrbocqgyxeqqtc`: `radar.sql`, `quote_notify.sql` and `radar_cron.sql` are applied; `radar-ingest` and `quote-notify` are deployed; Vault holds `project_url`, `radar_cron_secret`, `quote_webhook_secret`.
- Function secrets set: `RADAR_CRON_SECRET`, `QUOTE_WEBHOOK_SECRET`, `SITE_URL`, `NOTIFY_WEBHOOK_URL` (Discord). No email provider (no `RESEND_API_KEY`), so email alerts and the visitor auto-reply are off.
- `visitors.sql` is applied (2026-11-09): `quote_requests.visitor_id`, `crm_leads.track_token`, `visitor_links`, the `link_visitor` function and an updated `cleanup_old_page_views`; the `quote-notify` function was redeployed to link visitors. A second scheduled job, `page-views-retention-weekly` (Sundays 03:30 UTC), deletes unlinked page views older than 90 days (linked visitors: 365 days).
- `projects` is empty (2026-12-13): the four sample rows were deleted and the site shows no case studies until real ones are added in the admin.
- The daily job `radar-ingest-daily` runs at 03:00 UTC. The legacy Django tables (and their 267 rows, including 84 old page views) were dropped, and the temporary local backup was deleted on 2026-11-09, so that data no longer exists anywhere.
- The live `site_theme` row still stores the old `Manrope` / `Fira Code` defaults (rendered as Plus Jakarta Sans / JetBrains Mono through an alias in `applyTheme.js`); to replace them, pick Plus Jakarta Sans and JetBrains Mono in Settings → Theme and Save (saving without changing the dropdowns keeps the old values), or update the row with SQL.

## Notes

- **Backups:** `python3 scripts/backup.py` saves every public table and the `media` files to `~/portfolio-dj-backups` (the free plan has no scheduled backups), re-reads what it saved, and keeps the newest 8 timestamped folders (named folders are never deleted). It does not include auth users, and there is no restore script: rows are JSON, files keep their storage paths. A weekly systemd user timer on the main dev machine runs it (`~/.config/systemd/user/portfolio-backup.{service,timer}`, Sundays 10:00, `Persistent=true`, outside the repo; the service sets `DBUS_SESSION_BUS_ADDRESS` so the Supabase CLI can read its login). It runs only while that user session exists. Check it with `systemctl --user list-timers portfolio-backup.timer` and `journalctl --user -u portfolio-backup.service`. The copies hold personal data: keep them private.
- **Access check.** `node scripts/check-access.mjs` must pass after any policy, grant, function or hosting-header change. It covers anonymous visitors only.
- **Hosting cache.** `firebase.json` sends `Cache-Control: no-cache` for everything (HTML, sitemap, images; browsers revalidate cheaply) and then overrides it with `public, max-age=31536000, immutable` for hashed `js|css|woff2|woff|ttf` files. Later header rules win, so keep the asset rule last. Applied 2026-12-06; before that HTML used the Firebase default `max-age=3600` and a deploy could look stale for an hour. Verify a deploy with a cache-busted request.

- **Schema changes** are applied by running SQL in the Supabase SQL Editor; update `supabase/schema.sql` in the same commit so it stays the source of truth. `schema.sql` is for fresh setups: `INSERT ... ON CONFLICT DO NOTHING` seed rows never overwrite an existing row, so changed defaults (e.g. the theme fonts) do not alter a live database — change those through the admin UI.
- **Free-tier pausing.** Supabase pauses idle free projects after about a week. A paused project can stop resolving in DNS, which looks like the project was deleted (`ENOTFOUND`). Check the dashboard for "Paused" and restore it before debugging anything else.
- **Google Analytics 4 (optional).** Off unless `VITE_GA_MEASUREMENT_ID` (a `G-…` ID, public) is in `frontend/.env` when you run `npm run build`. It loads only after the visitor presses Allow on the consent banner (`ConsentBanner.jsx`, `utils/analytics.js`), never with Do Not Track or tracking turned off, with Google signals and ad personalization off. In GA, set data retention to 2 months (Admin, Data collection and modification, Data retention) because `Privacy.jsx` says so, and keep Google signals off. Reports are in Google Analytics; the admin Analytics page shows only the built-in data. The Privacy page shows the Google Analytics text and control only in a build that has the ID.
- **Analytics retention.** `cleanup_old_page_views(retention_days)` trims old `page_views` rows. The weekly cron job runs it (see below); from a browser it needs a signed-in admin.
- **Sitemap and feed.** `npm run build` first runs `scripts/generate-seo.mjs`, which reads the published posts (public anon read, same rule as the site) and the prototype slugs and rewrites `frontend/public/sitemap.xml` and `feed.xml`. If Supabase is unreachable or returns no posts it keeps the existing files and the build continues. A post only shows up after the next build and deploy; posts with a future date are added once their date has passed and you rebuild. Run `npm --prefix frontend run seo` to regenerate without building, and commit the changed files.
- **Custom domain.** Add it under Firebase Hosting → Add custom domain, then update the canonical URL base in `useDocumentMeta.js`, `index.html`, `sitemap.xml`, `feed.xml`, and `robots.txt`.
- **Rollback.** Firebase Hosting keeps release history; roll back from the Hosting console.
