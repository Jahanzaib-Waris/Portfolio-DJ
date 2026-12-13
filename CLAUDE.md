# CLAUDE.md

Guidance for Claude Code (claude.ai/code) and Antigravity in this repository. Keep this file short: rules and pointers only. Detail lives in `docs/` and is read on demand (see the docs map).

## What this is

**Jerry Dev Studio** (https://jerry-dev-studio.web.app/): a FlutterFlow and mobile engineering studio portfolio, client portal and technical publication.
- **Frontend:** React 19 + Vite SPA in `frontend/`, styled with the FlowBase design system (dark canvas, violet/sky accents, self-hosted Plus Jakarta Sans, Inter, JetBrains Mono). Works down to 320px.
- **Backend:** Supabase (Postgres 17 with RLS, Auth, Storage, Edge Functions). No app server.
- **Hosting:** Firebase Hosting, project `jerry-dev-studio`.
- **Admin:** route-guarded `/admin` with a visual blog block builder, theme editor, quote inbox, B2B CRM, Client Radar and an in-app Help & Guide. Public Feature Lab at `/prototypes`.

The retired Django API (`backend/`) was removed in December 2026; it stays in git history (before commit of that date) if ever needed.

## Docs map (read what the task needs)

| Working on | Read |
|---|---|
| Anything structural: layout, stack, data model, auth, data layer, theming, public pages | `docs/ARCHITECTURE.md` |
| CRM, Client Radar, scoring, pitches, follow-ups, quote-to-lead, alerts, visitor linking | `docs/CRM-AND-RADAR.md` |
| Feature Lab demos | `docs/PROTOTYPES.md` |
| Policies, grants, database or Edge Functions, uploads, headers, public inserts | `docs/SECURITY.md` |
| Setup, deploys, secrets, **current production state** | `docs/DEPLOYMENT.md` |
| How the admin features are meant to be used | `docs/ADMIN-GUIDE.md` |
| Requirements, block schema | `docs/SRS.md` |
| Test checklists | `docs/TESTING.md` (full), `docs/QUICK-TEST.md` (20 minutes) |

## Commands

```bash
cd frontend
npm run dev      # Vite dev server, http://localhost:5173/
npm run build    # production build to frontend/dist
npm run lint     # Oxlint
npm test         # Vitest, pure-logic tests (docs/TESTING.md)
```

```bash
firebase deploy --only hosting --project jerry-dev-studio   # from the repo root; deploys frontend/dist
```

```bash
python3 scripts/backup.py        # data and files to ~/portfolio-dj-backups (personal data, never commit)
node scripts/check-access.mjs    # live check of what an anonymous visitor can do; run after policy changes
```

Supabase (run from the repo root; the project ref is `fbeegpzrbocqgyxeqqtc`, and the account also holds unrelated projects that must never be touched):

```bash
supabase db query --linked "select ..."          # add -f file.sql for a file
supabase functions deploy <name> --project-ref fbeegpzrbocqgyxeqqtc --use-api
supabase secrets set KEY=value --project-ref fbeegpzrbocqgyxeqqtc   # `secrets list` shows hashes only
```

SQL lives in `supabase/` (`schema.sql` is the source of truth; `radar.sql`, `quote_notify.sql`, `radar_cron.sql`, `visitors.sql` are idempotent add-ons; `fixes/` are applied one-time repairs). Edge Functions are in `supabase/functions/` (`apollo-proxy`, `quote-submit`, `quote-notify`, `radar-ingest`), with shared radar code in `_shared/radar/` that the browser and Deno both import, and request guards in `_shared/http.ts`.

## New machine / fresh clone

Claude's own memory does not travel between machines; this file and `docs/` are the source of truth. On a new machine nothing below is set up yet:

1. Install Node (the main machine uses 24), `cd frontend && npm install`, then `cp .env.example .env` and fill in **all four** values (all public; `.env` is git-ignored): `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Supabase dashboard, Project Settings, API), `VITE_TURNSTILE_SITE_KEY` (Cloudflare dashboard, Turnstile) and `VITE_GA_MEASUREMENT_ID` (Google Analytics, Admin, Data streams). The build succeeds without the last two, but deploying it breaks the quote form and turns Analytics off.
1b. Personal config: `git clone https://github.com/Jahanzaib-Waris/claude-config ~/Desktop/Projects/claude-config && ~/Desktop/Projects/claude-config/install.sh` (links the personal `CLAUDE.md` and skills into `~/.claude`).
2. Supabase CLI: `supabase login`, then `supabase link --project-ref fbeegpzrbocqgyxeqqtc` from the repo root. Until then `--linked` commands fail. Firebase: `firebase login` (project set in `.firebaserc`). The main dev machine is already logged in to both.
3. **Secrets are not in the repo and cannot be read back.** Function secrets (`NOTIFY_WEBHOOK_URL` Discord webhook, `RADAR_CRON_SECRET`, `QUOTE_WEBHOOK_SECRET`, `SITE_URL`) live only in Supabase. `APOLLO_API_KEY` (Apollo.io) and `TURNSTILE_SECRET_KEY` (quote form spam check) are also function secrets. No provider key is stored in the browser. Never commit any of them.
4. Admin sign-in is a Supabase Auth user with `app_metadata.role = admin` (`docs/DEPLOYMENT.md` §1); public sign-up is off. There is no forgot-password flow (only Settings, Account while signed in); reset a lost password in the Supabase dashboard, Authentication, Users.
5. Also per machine, only if needed: the read-only audit connection (the `security-audit` skill, "Read-only audit role") and the weekly backup timer (`docs/DEPLOYMENT.md`, "Backups"). Old backups (`~/portfolio-dj-backups`) and audit reports (`docs/audits/`) are not in git: copy them when replacing a machine.
6. What is applied and deployed in production (cron jobs, secrets set, tables dropped) is in `docs/DEPLOYMENT.md`, "Current production state". Check it before assuming anything is missing.

## Working agreements

- **Personal rules come from `~/.claude/CLAUDE.md`** (repo `claude-config`, installed with its `install.sh`; see "New machine"). In short: production changes need explicit approval and a backup first (and if the permission system blocks one, do not route around it); default to free tools and ask before anything that costs money; never create task files in the repo; never write secrets into any file or synced config. Follow these even on a machine where that file is not installed yet.
- **No email provider is configured** (no-cost decision), so email alerts and the visitor auto-reply are off.
- **Engagement fit.** The studio is an independent contractor serving several clients. Scoped contract, freelance, part-time, project and retainer work is the target; exclusive full-time, W-2 and contract-to-hire roles are `not_fit`. Keep this in mind when changing radar scoring, sources or pitch text. Pitches must never invent metrics, timelines or results.

## Rules that apply to most changes

- **Security.** The repo is public. A signed-in user is not automatically admin, and public inserts use column-level grants: read `docs/SECURITY.md` before touching access.
- **Privacy notice.** `pages/Privacy.jsx` must stay accurate whenever tracking, retention or data sharing changes. Visitor linking uses a random browser ID linked to a contact only through the quote form or a tracked link (`?ref=<token>`); never add fingerprinting, IP lookups or other covert identification. Google Analytics is the one third-party tracker allowed, and only after the visitor consents (`utils/analytics.js`); do not load it, or any other tracker, before consent.
- **Help & Guide.** When a feature's behaviour or a button label changes, update the matching topic in `frontend/src/pages/admin/help/helpTopics.jsx` and `docs/ADMIN-GUIDE.md`. Write button names exactly as they appear in the UI.
- **Admin UI is calm and data-first:** flat panels, no hover lift, no decorative emoji, text no smaller than 12px, tables for lists, row actions in `RowActionsMenu`, toasts instead of `alert()` (details in `docs/ARCHITECTURE.md` §6).
- **Mobile:** every page and modal renders without horizontal scroll down to 320px (`px-4 sm:px-6`, stacked form grids, `max-h-[92vh]` modals; details in `docs/ARCHITECTURE.md` §8).
- **Feature Lab demos:** dummy data only, no third-party requests or trackers, usable by touch, mouse and keyboard, works at 320px; update `Privacy.jsx` if a demo uses a new browser capability. See `docs/PROTOTYPES.md`.
- **Dates:** use `localDateStr()` (`utils/dates.js`) for "today" in follow-up logic, not `toISOString()` (UTC).
- **Schema changes:** edit `supabase/schema.sql` in the same commit as any SQL applied to the database.
- **Sitemap and RSS feed** are generated from the published posts by `frontend/scripts/generate-seo.mjs` on every `npm run build` (`prebuild`). Do not edit them by hand. A new post appears after the next build and deploy; commit the regenerated files.
- **Hosting cache:** `firebase.json` serves HTML and other non-hashed files with `no-cache` and hashed JS/CSS/fonts as one-year `immutable` (applied 2026-12-06), so a deploy reaches returning visitors on their next load. Rule order matters: the `no-cache` rule must stay before the asset rule. Still verify a deploy with `curl -sI "https://jerry-dev-studio.web.app/?cb=$RANDOM"`.
- **Testing in a browser:** use a temporary `.claude/launch.json` and delete it before committing; pure-logic and Deno checks are described in `docs/ARCHITECTURE.md` §9.
