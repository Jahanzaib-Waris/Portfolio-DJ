# Quick test pass

A fast, surface-level walkthrough to confirm the live site works end to end — about 20 minutes,
no technical depth required. For a thorough checklist, see `TESTING.md` instead.

Site: `https://jerry-dev-studio.web.app` · Admin: `https://jerry-dev-studio.web.app/admin`

Just deployed? A browser can show the previous version for up to an hour. Hard-refresh, or add
`?cb=1` to the address.

## 1. Public site (7 min)

- [ ] Homepage loads — hero, Feature Lab strip, "Recent builds & solutions", footer all show up
- [ ] Nav works: Solutions, Prototypes, Blog, Services, About (there is no Projects link in the nav)
- [ ] Open a blog post from the list — content renders correctly (headings, links, code blocks,
      sticky table of contents, reading-progress bar)
- [ ] Footer "Projects" link → open a project card — the case-study modal shows thumbnail, tags,
      repo/live links
- [ ] Prototypes → all five demos are listed; open two of them. Each shows in a phone frame that
      fits on screen without scrolling; Mobile / Tablet / Web switches the frame; "Reset demo"
      starts it over
- [ ] In a demo, do the main action (swipe a card, ask the chat a question, tap a map pin, or
      finish the survey), then "Ask about this feature" opens the quote form naming the prototype
- [ ] Click "Start a project" → fill the form → submit → see a success message (use a test name
      and your own email; delete it in step 2)
- [ ] Footer "Privacy" link loads, and "Turn tracking off" / "Turn tracking back on" works
- [ ] Visit a made-up URL (e.g. add `/does-not-exist`) → a proper "Page not found" page, not a
      blank screen
- [ ] Resize the browser to ~320px wide — no horizontal scrollbar on any public page

## 2. Admin panel (11 min)

- [ ] Log in at `/admin/login` with the Supabase admin email + password
- [ ] Dashboard shows its summary cards, pipeline value, and action-required feeds
- [ ] Blog → open an existing post or create one → save → check it shows/updates on `/blogs`
- [ ] Blog → set a **future** publish date on a test post → it appears in the admin list but
      **not** on the public `/blogs` page (check in a private window)
- [ ] Portfolio → Projects → turn on "Featured Spotlight" for one → confirm it appears on the
      Home page under "Recent builds & solutions"
- [ ] Quote requests → your test request from step 1 is there; expanding it shows "Before they
      contacted you" with the pages you visited (empty if tracking was off)
- [ ] The quote's row menu offers "View in CRM pipeline" (not "Convert to deal"), and Sales &
      CRM → Pipeline & Deals has exactly one lead for that request
- [ ] Open that lead → "Website visits" lists the pages; copy the tracked link, open it in a
      private window, reopen the lead → the new visit appears
- [ ] In the same lead, log an Email activity → the stage becomes Contacted and a follow-up date
      is set 3 days out
- [ ] Client Radar → stored posts load with a "last fetched" time from the past day; "Refresh
      Feeds" works; "Dismiss" hides a post and "Show dismissed" brings it back
- [ ] Discord → the new-quote alert arrived
- [ ] Help & Guide → search finds a topic and the topic page opens
- [ ] Settings → Theme → change a color → Save → confirm the public site's accent changed
      (reload may be needed), then change it back
- [ ] Settings → Branding → change the site name → confirm it updates the browser tab title, then
      change it back
- [ ] Settings → API Integrations → "Test Connection" for the configured AI provider succeeds
- [ ] Clean up: delete the test quote, the test lead and any test post
- [ ] "Log out" → confirm you land back on the login screen, and Back doesn't reveal the panel

## 3. Quick security/SEO spot-check (2 min)

- [ ] In a private window, open `/admin` → redirected to `/admin/login`
- [ ] Visit `/robots.txt`, `/sitemap.xml` and `/feed.xml` → plain text/XML, not the app shell
- [ ] Open Home, Blogs, and a blog post → the browser tab title is different on each
- [ ] In a private window, call a private table directly and expect an empty result or an error,
      never data (replace the placeholders with your project values):
      `curl "https://<project-ref>.supabase.co/rest/v1/quote_requests?select=*" -H "apikey: <anon key>"`

## If something fails

Note which checklist item broke and what you saw (screenshot helps) — that's enough to hand
back for a fix. No need to dig into *why* it broke yourself.
