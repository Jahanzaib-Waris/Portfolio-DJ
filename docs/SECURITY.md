# Security rules and traps

Read before changing a table, policy, database function, Edge Function, upload or hosting header. The sign-in and access model is in `ARCHITECTURE.md` §5.

**This repo is public.** Audit reports stay in `docs/audits/` (git-ignored). Never commit backups, reports or a description of an unfixed hole.

## When you change the database

- **New table:** enable RLS; one policy per operation (never `FOR ALL`); admin policies are `TO authenticated` and check `(SELECT public.is_admin())`. `TO authenticated` alone does not mean admin. Revoke `anon` on private tables. New tables no longer give `anon` any rights by default (`ALTER DEFAULT PRIVILEGES`), so a public table needs an explicit `GRANT SELECT ... TO anon`.
- **New column on `page_views`:** visitors have **column-level** `INSERT` grants. Add the column to the grant and to the length constraint in `schema.sql`, or the public insert fails with "permission denied".
- **New column on `quote_requests`:** visitors cannot insert at all; the `quote-submit` function does. Add the column to the function's `row` and to the length constraint.
- **Longer form field:** change the `CHECK` constraint together with `maxLength` in `EnquiryForm.jsx` or the slices in `trackPageView`.
- **`SECURITY DEFINER` function:** set `search_path`, and revoke from `PUBLIC, anon, authenticated` **by name** (default privileges grant the roles directly, so revoking `PUBLIC` alone does nothing).
- **Cron calls have no JWT:** a function that pg_cron runs must refuse browser roles, not require `is_admin()`.
- **Counting inside a trigger** on a table the caller cannot read needs `SECURITY DEFINER`, or it counts zero.
- `schema.sql` must run before `radar.sql` and `visitors.sql` (they use `is_admin()`).

## Public insert caps

Quotes: 10 an hour, 30 a day. Page views: 300 an hour, 1500 a day (extra ones are dropped). They are site-wide, because there are no IP lookups and anything the caller sends can be faked, so a flood of page views can still drop analytics.

The quote form is behind Cloudflare Turnstile: the browser cannot insert into `quote_requests`; the `quote-submit` function checks the token (secret `TURNSTILE_SECRET_KEY`, site key `VITE_TURNSTILE_SITE_KEY` in the build) and inserts with the service role, so the caps and size checks still apply. Without the site key the form refuses to send. Cloudflare's script loads only on the form and is disclosed in `Privacy.jsx`; the visitor's address is not sent in the check. Cloudflare publishes test keys (always pass) for local work.

## Edge Functions

Shared guards are in `supabase/functions/_shared/http.ts` (`isAdmin`, `withCors`, `secretMatches`; test: `deno test supabase/functions/_shared/http_test.ts`). A new browser origin (custom domain, other dev port) must be added to the CORS list there. Return short error messages and log the detail. Webhook posts send `allowed_mentions: { parse: [] }`.

## Other limits

- Uploads: the `media` bucket takes 10 MB per file, images and PDF only. A new type needs the bucket's list in `schema.sql` changed.
- Security headers are in the `**` rule of `firebase.json`. The site may frame itself; other sites may not.
- The `media` bucket has no public `SELECT` policy: files load by URL, and such a policy would let anyone list every file name. Only admins can read through the API.
- Saving or deleting a blog post, project, branding or profile removes media files the old row used and the new one does not (`dropUnused` in `api/client.js`; best effort, never blocks the save). Files are found by their public URL anywhere in the row, so a media URL pasted into two rows would be removed with the first.
- Links built from stored or scraped data go through `safeUrl` (`utils/safeUrl.js`, http and https only); `quote_requests` also rejects `javascript:`, `data:` and `vbscript:` links.
- Text that reaches a CSV export goes through `csvCell` (`utils/csv.js`) to stop spreadsheet formulas.

## Checking

`node scripts/check-access.mjs` after any change above (anonymous visitors only; a signed-in non-admin is not covered). Back up first with `python3 scripts/backup.py` (see `DEPLOYMENT.md`).

Expected advisor warnings: `link_visitor` (public on purpose), `rls_auto_enable` (platform event trigger), and signed-in access to `get_analytics_summary` and `cleanup_old_page_views` (both check admin inside).
