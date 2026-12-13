# Portfolio-DJ — Project Reference

**Jerry Dev Studio** ([https://jerry-dev-studio.web.app/](https://jerry-dev-studio.web.app/)): a FlutterFlow & mobile engineering studio portfolio, client portal, and technical publication built with the **FlowBase** design system (deep navy canvas, violet primary, sky blue accents, self-hosted typography). A React (Vite) single-page app on **Firebase Hosting**, talking **directly to Supabase** (PostgreSQL, Supabase Auth, Storage, Row Level Security, Edge Functions). There is no application server: authorization lives in RLS policies, and the two server-side integrations run as Supabase Edge Functions.

The admin panel (`/admin`) is a route-guarded control panel: grouped sidebar, live analytics, content CRUD, the FlowBase Visual Block Builder V2, site settings, a runtime-editable theme, and a B2B sales CRM.

Last updated: 2026-11-09.

---

## 1. Directory layout

```
Portfolio-DJ/
├── CLAUDE.md                entry point for AI coding sessions — read this first
├── README.md                setup instructions
├── firebase.json            Hosting config: serves frontend/dist, SPA rewrite, immutable asset caching
├── docs/                    ARCHITECTURE (this file), SECURITY, CRM-AND-RADAR, DEPLOYMENT, SRS, TESTING and others
│
├── scripts/                 backup.py, check-access.mjs
│
├── supabase/
│   ├── schema.sql           tables, indexes, RLS policies, storage bucket, RPCs, seed rows (idempotent)
│   ├── seed_scheduled_blogs.sql   editorial-calendar blog seed
│   ├── quote_notify.sql     trigger that calls quote-notify (run after deploying it; needs Vault secrets)
│   ├── radar.sql            radar_items table + crm_leads.source_url (run once; app falls back to live fetching without it)
│   ├── radar_cron.sql       pg_cron schedule for radar-ingest (needs Vault secrets)
│   ├── fixes/               one-time repair and migration scripts (already applied)
│   ├── config.toml          edge function config (verify_jwt on for the two proxies, off for quote-notify and radar-ingest)
│   └── functions/
│       ├── apollo-proxy/    Apollo.io contact enrichment
│       ├── quote-submit/    quote form inserts after a Turnstile check
│       ├── quote-notify/    Quote alerts, optional auto-reply, auto-created CRM lead (called by a DB trigger)
│       ├── radar-ingest/    Daily server-side radar fetch → radar_items, plus digest (pg_cron or admin button)
│       ├── _shared/http.ts  admin check, CORS allow-list, secret comparison
│       └── _shared/radar/   text.js, scoring.js, sources.js: parsing, scoring and fetching shared by the browser and the functions
│
├── frontend/                React 19 + Vite SPA
│   ├── public/              favicons, manifest.json, robots.txt, sitemap.xml, feed.xml,
│   │                        fonts/ (self-hosted variable woff2)
│   └── src/
│       ├── main.jsx, App.jsx    entry; route table; applies the site theme once at boot
│       ├── index.css            FlowBase tokens (CSS custom properties) + component classes
│       ├── api/
│       │   ├── supabase.js      client + uploadMedia() to the `media` bucket
│       │   ├── client.js        every data call (the contract the UI codes against) + TTL cache
│       │   ├── aiClient.js      pitch generation (local Ollama or built-in), engine settings in localStorage
│       │   ├── apolloClient.js  enrichment via apollo-proxy
│       │   ├── radarClient.js   Hacker News / RemoteOK / Jobicy fetchers
│       │   └── radarScoring.js  0–100 opportunity score + freshness decay
│       ├── auth/            AuthProvider (Supabase session listener), authContext
│       ├── hooks/           useDocumentMeta (SEO), usePaginatedList
│       ├── utils/           applyTheme, blogBlocks (Block Builder <-> HTML), slugify, buildPayload, apiErrors
│       ├── components/      PublicLayout, NavBar, Footer, RequestQuoteModal, RichTextContent, ...
│       │   └── admin/       AdminLayout, RequireAuth, Toast*, AdminPageHeader, BlogBlockBuilder,
│       │                    BlockPreviewRenderer, BlockPropertiesDrawer, RichTextEditor, ...
│       └── pages/
│           ├── Home, Solutions, Blogs, BlogDetail, Projects, NotFound
│           └── admin/       Dashboard, BlogList/Editor, ProjectList/Editor, SkillsManager, ProfileEditor,
│                            QuoteInbox, Analytics, crm/ (Pipeline, Prospects, ClientRadar, LeadDetailDrawer),
│                            settings/ (Account, Branding, ThemeEditor, Integrations)
```

### Retired Django API

The original Django 6 + DRF API (`backend/`) was removed in December 2026 and stays in git history. Its data model was ported to `supabase/schema.sql`; the analytics aggregation became the `get_analytics_summary` RPC.

---

## 2. Stack and packages

### Frontend (`frontend/package.json`)

| Package | Why it's here |
|---|---|
| `react` / `react-dom` ^19 | UI |
| `react-router-dom` ^7 | Routing; admin and CRM pages are `lazy()` chunks |
| `@supabase/supabase-js` ^2 | Database, Auth, Storage, Edge Function invocation |
| `@tiptap/*` ^3 | Rich-text editing in the blog editor and block text elements |
| `dompurify` | Sanitizes post HTML before rendering |
| `vite` ^8, `@vitejs/plugin-react` | Build tool and dev server |
| `tailwindcss` + `@tailwindcss/vite` ^4 | Styling (Tailwind v4, tokens in CSS `@theme`) |
| `oxlint` | Linter (`npm run lint`) |

### Platform

- **Supabase** (PostgreSQL 17, Auth, Storage, Edge Functions on Deno).
- **Firebase Hosting** — project `jerry-dev-studio`. `firebase.json` rewrites every path to `/index.html` and marks js/css/font assets `immutable` for a year.

---

## 3. Data model (`supabase/schema.sql`)

All tables have RLS enabled. "Admin" below means an `authenticated` user whose `app_metadata.role` is `admin` (`public.is_admin()`). Other signed-in users get public access only. Keep sign-ups disabled in the Supabase dashboard all the same.

| Table | Purpose | Key columns | Public access | Admin |
|---|---|---|---|---|
| `profiles` | Singleton owner profile | `name`, `tagline`, `bio`, `photo`, `resume`, `email`, `github_url`, `linkedin_url` | read | all |
| `skills` | Home page tech-stack cards | `name`, `description`, `display_order` | read | all |
| `blog_posts` | Articles | `title`, `slug` (unique), `category`, `excerpt`, `content` (HTML), `cover_image`, `published_date`, `is_published` | read **only if** `is_published AND published_date <= CURRENT_DATE` | all (incl. drafts/future) |
| `projects` | Case studies | `title`, `description`, `tech_stack` (CSV), `thumbnail`, `repo_url`, `live_url`, `display_order`, `is_featured` | read | all |
| `quote_requests` | Inbound enquiries | `name`, `email`, `service`, `backend`, `budget`, `timeline`, `project_link`, `project_details` | **insert only**, listed columns (non-empty and length limits, site-wide cap) | read/update/delete |
| `site_branding` | Singleton (id = 1) | `site_name`, `logo`, `favicon` | read | all |
| `site_theme` | Singleton (id = 1), runtime theme | 8 colour tokens, `font_display`, `font_mono`, `radius_scale`, `shadow_intensity`, `button_style`, `card_style` | read | all |
| `page_views` | Analytics events | `path`, `referrer`, `is_blog_post`, `slug`, `session_key` | insert only, listed columns (length limits, site-wide cap) | read |
| `crm_leads` | Sales pipeline | `name`, `company`, `job_title`, `email`, `linkedin_url`, `stage`, `temperature`, `source`, `deal_value`, `tech_stack[]`, `next_follow_up`, `quote_request_id` | none | all |
| `visitor_links` | Which browser IDs belong to which lead (optional; `supabase/visitors.sql`) | `visitor_id`, `lead_id`, `source` (`quote`/`link`) | none | all |
| `radar_items` | Stored Client Radar posts (optional; `supabase/radar.sql`) | `source_url` (unique), `company`, `title`, `posted_at`, `score`, `fit`, `status` (`new`/`dismissed`/`imported`), `lead_id`, `first_seen_at`, `last_seen_at`, `notified_at` | none | all |
| `crm_activities` | Per-lead timeline | `lead_id` (cascade), `type`, `content` | none | all |

Functions (RPCs):

- `get_analytics_summary(days)` — totals, daily series, top pages/posts/referrers, quote trend, in one query.
- `cleanup_old_page_views(retention_days)` — retention sweep (clamped to 7–365 days), run weekly by pg_cron when `visitors.sql` is applied; from a browser it needs the admin.

Storage: public-read `media` bucket (10 MB per file, images and PDF only); only the admin may upload/update/delete. `uploadMedia(file, folder)` in `api/supabase.js` returns the public URL, which is what gets stored in the `photo`, `thumbnail`, `cover_image`, `logo`, `favicon` columns.

CRM stage values: `lead`, `contacted`, `proposal`, `negotiation`, `closed_won`, `closed_lost`. Temperatures: `cold`, `warm`, `hot`.

---

## 4. How the data layer works

**`api/client.js`** is the single place that talks to Supabase. It preserves the response shapes the UI was originally written against: list calls return a `{ count, next, results }` envelope, and file fields accept `File` objects that are uploaded via `uploadMedia` before the row is written.

**Egress and quota controls**

- `getBlogPosts()` omits `content` — the list only needs metadata; the body is fetched by `getBlogPost(slug)`.
- A TTL cache (`getCached` / `setCached` / `invalidateCache`) keeps results in memory and `sessionStorage` (default 5 min). Mutations invalidate by key prefix.
- `trackPageView` skips headless/bot user agents, de-dupes the same path within 30 s, and keys visitors with a random `__pv_session` id in `localStorage` (no IP, no cookies).
- `cleanup_old_page_views` trims the table weekly (see `DEPLOYMENT.md`).

**Scheduled publishing.** There is no cron. Public queries filter `is_published = true AND published_date <= today`, and the same rule is enforced in RLS, so a future-dated post is invisible to anonymous readers (the API and a direct REST call alike) until its date arrives. Admins see everything.

**Quote requests.** `submitQuoteRequest` sends exactly the `quote_requests` columns and does not chain `.select()` — anonymous users have INSERT but not SELECT, so the insert uses `return=minimal`. Spam resistance is RLS validation, length limits and site-wide hourly and daily caps (`SECURITY.md`).

**Fallbacks.** If `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are missing, `isSupabaseConfigured` is false and `client.js` returns `null`/defaults instead of crashing; `BlogDetail` and `Solutions` additionally fall back to bundled sample posts (`src/data/fallbackBlogDetails.json`).

---

## 5. Authentication and authorization

- **Sign-in:** `supabase.auth.signInWithPassword(email, password)`. `AuthProvider` subscribes to `onAuthStateChange`; the Supabase SDK persists and silently refreshes the session (`persistSession`, `autoRefreshToken`). There is no custom token store.
- **Route guard:** `RequireAuth` blocks `/admin/*` until a session exists, preserving the originally requested URL for the post-login redirect. `/admin/login` sits outside the guard.
- **The real enforcement is RLS**, not the guard. Hiding a route is UX; the policies in §3 are what stop a caller from writing or reading private rows. Admin policies are one per operation, `TO authenticated`, and check `public.is_admin()`; storage writes on `media` do the same.
- **Admin role:** set server-side in `auth.users.raw_app_meta_data` (`{"role":"admin"}`); the user signs out and in so the token carries it. Without it the admin screens are empty and the functions answer 401. Keep public sign-ups disabled.
- **Login throttling** is Supabase Auth's built-in rate limiting.
- **Edge Functions** `apollo-proxy` is deployed with `verify_jwt = true` *and* require an admin user (`getUser()` plus `isAdmin`), as does a browser call to `radar-ingest`. CORS allows only the site and `localhost:5173`; guards live in `supabase/functions/_shared/http.ts`. `apollo-proxy` reads the Apollo key from the `APOLLO_API_KEY` secret, so it must never be callable anonymously.
- **Third-party keys:** the Apollo key is a function secret (`APOLLO_API_KEY`). No provider key is stored in the browser; the cloud AI providers were removed for that reason. Only the AI engine choice and a local Ollama URL and model are kept in `localStorage`.
- **Content safety:** post HTML is sanitized with DOMPurify before rendering (`RichTextContent`).

---

## 6. Admin panel

| Route | Page | Notes |
|---|---|---|
| `/admin` | `Dashboard` | Clickable KPI cards, pipeline value, quick launchpad, action-required feeds |
| `/admin/blog`, `/new`, `/:slug/edit` | Blog CMS | FlowBase Visual Block Builder V2 + rich text; scheduling via `published_date` |
| `/admin/analytics` | `Analytics` | Calls `get_analytics_summary` (the built-in analytics only; Google Analytics reports live in Google) |
| `/admin/projects`, `/new`, `/:id/edit` | Projects | |
| `/admin/skills`, `/admin/profile` | Skills / Profile | |
| `/admin/quotes` | `QuoteInbox` | Read/delete; **Convert to Deal** inserts a `crm_leads` row linked by `quote_request_id` |
| `/admin/crm` | `CrmPipeline` | Kanban by stage, deal value, follow-up alerts, mobile list toggle |
| `/admin/crm/prospects` | `CrmProspects` | Directory with CSV export and outreach shortcuts |
| `/admin/crm/radar` | `ClientRadar` | Live hiring-feed aggregator with 1-click CRM ingestion |
| `/admin/settings/account` | `AccountSettings` | Password change via Supabase Auth |
| `/admin/settings/branding`, `/theme` | Branding / `ThemeEditor` | Writes `site_branding` / `site_theme` |
| `/admin/settings/integrations` | `IntegrationSettings` | AI provider + Apollo keys, connection tests |
| `/admin/help`, `/admin/help/:slug` | `HelpIndex`, `HelpTopic` | In-app Help & Guide: searchable topic list, quick answers, 8 topic pages with an "On this page" list and previous/next links. Content is data in `pages/admin/help/helpTopics.jsx` (building blocks in `HelpBlocks.jsx`) |
| `*` under `/admin` | `AdminNotFound` | |

`AdminLayout` provides the grouped sidebar, live badges (unread quotes, CRM follow-ups due), the identity dropdown, and a mobile slide-over drawer. Feedback uses the shared toast system (`useToast()`); `AdminPageHeader` supplies breadcrumbs and the sticky save/cancel bar with a dirty-state badge.

**Admin UI conventions** (calm, data-first): flat panels with no hover lift (scoped under `.admin-shell` in `index.css`), no decorative emoji or `// eyebrow` labels, text no smaller than 12px (`text-xs`), `text-slate-400` (not 500) for secondary text, tables for lists (`tableWrapClass`, `thClass`, `tdClass` in `formStyles.js`) with secondary actions in `RowActionsMenu.jsx`, toasts instead of `alert()`. **Help & Guide:** when a feature's behaviour or a button label changes, update the matching topic in `helpTopics.jsx` and `docs/ADMIN-GUIDE.md`; button names are written exactly as they appear in the UI.

### FlowBase Visual Block Builder V2

Blog posts are composed from auto-layout containers (row/column) and atomic elements (heading, text, image, table, list, video, code card, callout, pull quote, button). Storage is **lossless dual-format** in `blog_posts.content`: clean semantic HTML (so readers, crawlers and RSS need no JS) followed by the exact block tree, URI-encoded in a trailing comment:
`<!-- FLOWBASE_BLOCKS_V2:<encoded_json>:FLOWBASE_BLOCKS_V2 -->`.
Reopening a post runs `parseHTMLToBlocks()` (in `utils/blogBlocks.js`) to rebuild the editable tree. Full block schema: `docs/SRS.md` §4.

### CRM and lead tooling

Client Radar, scoring, pitches, follow-up cadence, quote-to-lead flow, Apollo, the AI pitch engine and visitor linking are documented in **`docs/CRM-AND-RADAR.md`**.

---

## 7. Public site

| Path | Page |
|---|---|
| `/` | `Home` — hero, tech stack, featured work (up to 4 `is_featured`, else the first 4; 2 on phones; the section is hidden while there are no projects), CTA |
| `/solutions` | `Solutions` — FlutterFlow fix/guide library: category-filtered post cards backed by `getBlogPosts`, with built-in fallback posts |
| `/blogs`, `/blogs/:slug` | `Blogs` (category filter, Load more) / `BlogDetail` (sticky TOC with scroll-spy, reading-progress bar) |
| `/projects` | `Projects` — cards + deep-dive modal (no longer linked from the navbar; the prototypes replace it; still linked from the footer, and from Home once a project exists). No sample or fallback projects and no testimonials: only real work and real quotes may be shown |
| `/prototypes`, `/prototypes/:slug` | `Prototypes`, `PrototypeDetail` — Feature Lab: interactive demos (swipe cards, AI chat, voice chat, map with custom pins, survey matching) driven by `src/prototypes/registry.js`; see `docs/PROTOTYPES.md`. Demos render inside phone / tablet / browser frames (`prototypes/device/`) with a pastel "kawaii" app theme (`prototypes/kawaii.jsx`) |
| `/privacy` | `Privacy` — what is recorded, retention, and a per-browser tracking opt-out |
| `*` | `NotFound` |

`PublicLayout` fetches profile and branding once, drives dynamic branding (nav name/avatar, favicon), fires `trackPageView` on each route change, and hosts the global quote modal. Admin routes don't use this layout, so admin traffic is never counted.

**SEO.** `useDocumentMeta` sets per-page title, description, canonical URL (`https://jerry-dev-studio.web.app/...`), OpenGraph/Twitter tags and JSON-LD (`WebSite`, `Organization`, `Blog`, `BlogPosting`, `BreadcrumbList`). Static assets: `sitemap.xml`, `feed.xml` (RSS 2.0), `robots.txt`, `manifest.json`, favicon suite. Because this is a client-rendered SPA, link-preview bots that don't run JS only see the static `index.html` tags, not per-post titles/images; Google's crawler does execute JS. `sitemap.xml` and `feed.xml` are generated at build time by `frontend/scripts/generate-seo.mjs` (`prebuild`) from the published posts and the prototype registry, so a new post appears after the next build and deploy.

---

## 8. Theming and typography

Tailwind v4, configured in CSS via `@theme` in `index.css` — there is no `tailwind.config.js`. FlowBase palette:

- **Canvas:** `#0A0C16`, with fixed radial glows (violet `#7C6CFF` top, sky `#38BDF8` right).
- **Panels:** `#11142A` → `#171B35`, 1px `#232848` borders.
- **Accents:** `#6D5AF6` primary (with glow), `#7C6CFF` decorative violet, `#38BDF8` links/kickers.
- **Typography (self-hosted variable woff2 in `frontend/public/fonts/`):**
  - Display: **Plus Jakarta Sans** (`--font-display`)
  - Body: **Inter** (`--font-sans`)
  - Mono: **JetBrains Mono** (`--font-mono`, `--font-mono-ui`)
  - Plus Jakarta Sans and Inter are preloaded in `index.html` for zero layout shift.

**Fonts are also theme data.** `site_theme.font_display` / `font_mono` can be changed in the Theme Editor, limited to the self-hosted files (`DISPLAY_FONTS`, `MONO_FONTS` in `utils/applyTheme.js`). No font is loaded from a third party, because that would send every visitor's IP to it before any consent; any other stored value (including the old `Manrope` / `Fira Code` defaults) renders as the default. To offer another font, add its woff2 to `public/fonts/`, an `@font-face` in `index.html`, and its name to the list.

Runtime theming: `utils/applyTheme.js` resolves the `site_theme` row into CSS custom properties (`--color-void`, `--color-panel`, `--color-panel-edge`, `--color-neon-blue`, `--color-neon-indigo`, `--color-accent`, `--theme-radius`, `--theme-shadow`, button/card vars, `--font-display`, `--font-mono-ui`) on `document.documentElement` — no rebuild or redeploy. `App.jsx` applies it once at boot; `ThemeEditor` previews using the same resolvers. One theme, not a gallery. The site is dark-only.

Key component classes: `.system-panel`, `.system-button` / `-primary`, `.system-heading`, `.eyebrow`, `.fb-kicker`, `.fb-grad-text`, `.fb-card`, `.fb-window`, `.fb-cta`, `.fb-stat`, `.fb-chip`, `.skeleton`, `.markdown-body`.

### Motion

CSS only, no animation library (`index.css`): hero entrance, process flow line, scroll reveal (`animation-timeline: view()`, static where unsupported) and Feature Lab icon hints (`fb-hint-<slug>`, so a new prototype needs its own). The reveal animates `translate`, so do not put a Tailwind `hover:-translate-*` class on a `.fb-card` inside `.fb-section` (the animation wins; `.fb-card:hover` already lifts with `transform`). A global `prefers-reduced-motion` rule turns motion off.

### Mobile standards (320–430px)

Every page and modal must render without horizontal scroll down to 320px. Outer wrappers use `px-4 sm:px-6`; multi-column forms stack with `grid-cols-1 sm:grid-cols-2|3`; modals use `max-h-[92vh] sm:max-h-[85vh] overflow-y-auto` and `p-2.5 sm:p-4`; drawers use `w-[84vw] max-w-xs` or `w-full sm:max-w-xl`.

---

## 9. Local development

```bash
cd frontend
npm install
cp .env.example .env     # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev              # http://localhost:5173/
npm run build            # -> frontend/dist
npm run lint
```

There is no local backend to start. The dev server talks to whichever Supabase project `.env` points at, so **local development writes to the same database as production unless you point `.env` at a separate project**. Only the anon key belongs in the frontend; never put the service-role key there.

Database setup on a fresh Supabase project: run `supabase/schema.sql` in the SQL Editor (idempotent; `radar.sql` and `visitors.sql` need it first), then optionally `supabase/seed_scheduled_blogs.sql`, then create the admin user under Authentication → Users, give it the admin role (`DEPLOYMENT.md` §1) and disable public sign-ups.

**Checking changes.**
- *Browser:* public pages need no login. Create a temporary `.claude/launch.json` (`npm --prefix frontend run dev -- --port 5173 --strictPort`), start it with the preview tool, and **delete it before committing** (it is untracked, so `git add -A` would include it). Admin screens need a signed-in session: verify their data queries by SQL/API and ask the user to look at the UI.
- *Pure logic* kept in plain `.js` modules (scoring, cadence, pitch, swipe/map/survey/assistant logic, visitor utils) can be checked with short `node --input-type=module -e` scripts, stubbing browser globals. Edge Functions type-check with `deno check --config deno.json index.ts`.

---

## 10. Deployment

Frontend: `npm run build` then `firebase deploy --only hosting`. Edge Functions: `supabase functions deploy <name> --project-ref fbeegpzrbocqgyxeqqtc --use-api`. Schema changes are applied by running SQL (SQL Editor or `supabase db query --linked -f`). Full walkthrough in `docs/DEPLOYMENT.md`.

**Known gotcha:** Supabase free-tier projects auto-pause after about a week of inactivity, and a paused project can stop resolving in DNS — which looks exactly like a deleted project (`ENOTFOUND`). Check the dashboard for a "Paused" state before assuming the database is gone. As of 2026-11-09 the project `fbeegpzrbocqgyxeqqtc` resolves and answers REST and Auth requests.

---

## 11. Not built yet / deliberately deferred

- **Email on quote submission** — alerts go to Discord; no email provider is configured.
- **Forgot-password email flow** — password change is self-service while signed in.
- **Server-side search** — admin search boxes filter only already-loaded items.
- **Bulk actions** — no multi-select delete.
- **Per-post link previews** — needs SSR or a prerender/proxy step.
- **Automated tests** — no frontend test suite; verification is manual (`docs/TESTING.md`). Only `scripts/check-access.mjs` and the function guard test run by command.
- **Multiple admin roles** — there is one `admin` role (see §5).
- **Multi-theme gallery** — `site_theme` is a singleton by design.
