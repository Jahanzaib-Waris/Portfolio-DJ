# CRM, Client Radar and visitor linking

Reference for the sales side of the admin panel (`/admin/crm/*`, `/admin/quotes`). Routes and the data model are in `ARCHITECTURE.md` (§3, §6); how to use it day to day is in `ADMIN-GUIDE.md`; setup of the server pieces is in `DEPLOYMENT.md` (§7-9).

## Pieces and where they live

| Piece | Code |
|---|---|
| Kanban pipeline (stage keys `lead, contacted, proposal, negotiation, closed_won, closed_lost`; stage moves are logged to the lead timeline) | `pages/admin/crm/CrmPipeline.jsx` |
| Directory with CSV export and outreach shortcuts | `CrmProspects.jsx` |
| Lead inspector: outreach, activity timeline, follow-up cadence, pitch engine, Website visits | `LeadDetailDrawer.jsx`, `crmCadence.js` |
| Client Radar (feeds, App Rescue Scanner tab, Search Links tab) | `ClientRadar.jsx`, `RescueScanner.jsx`, `api/radarClient.js`, `api/appStoreClient.js` |
| Shared parsing, scoring and fetching (browser and Deno) | `supabase/functions/_shared/radar/{text,scoring,sources}.js` |
| Server-side ingestion and digest | `supabase/functions/radar-ingest` |
| Inbound quotes (table, expandable rows, row-actions menu) | `pages/admin/QuoteInbox.jsx` |
| New-quote alert and automatic lead | `supabase/functions/quote-notify` + `supabase/quote_notify.sql` |
| Visitor history component | `components/admin/VisitHistory.jsx`, `utils/visitor.js` |

## From quote to lead

`quote-notify` creates the CRM lead automatically when a quote arrives (stage Lead, hot, follow-up tomorrow, deal value from the budget). **Convert to deal** in the inbox is idempotent: it links the existing lead instead of creating a second one. Budget options map to fixed deal values in `api/client.js` (never parse the budget text into a number; an earlier version produced millions).

## Alerts

`NOTIFY_WEBHOOK_URL` (a Discord webhook, set as a Supabase function secret) receives new-quote alerts and the daily radar digest. No email provider is configured (no-cost decision), so email alerts and the visitor auto-reply are off.

## Dates

Use `localDateStr()` (`utils/dates.js`) for "today" in follow-up logic, not `toISOString()` (that is UTC and shows the wrong day in the evening).

## Client Radar, scoring, pitches, cadence

- **Client Radar** (`radarClient.js`) pulls Hacker News (the latest "Who is hiring?" thread, found via the `whoishiring` author tag; top-level posts only; several stack queries merged), RemoteOK, and Jobicy, and lists freelance-marketplace scanners. The monthly "Freelancer? Seeking freelancer?" thread was last posted in October 2025; the fetcher uses it only if a post from the last 45 days exists. Obfuscated emails (`name [at] domain [dot] com`) are recognised.
- **Opportunity Score** (`radarScoring.js`) is a deterministic 0–100 rule set, not an LLM call: freshness decay (30), reachability (15), tech-stack match (25), and **engagement fit** (30). `classifyEngagement` labels each post `fit` (contract / freelance / part-time / project / retainer wording), `unclear`, or `not_fit` (exclusive full-time, W-2, contract-to-hire, benefits, fixed 40-hour weeks), because the studio serves several clients and does not take exclusive employment. The radar hides `not_fit` posts by default (toggle), and shows a fit badge on every card.
- **Two modes.** With `radar_items` present and filled, Client Radar shows *stored* posts that the `radar-ingest` function fetched server-side (daily via `pg_cron`, or on demand by the admin with the Refresh Feeds button): the shared parsing/scoring code runs in Deno, new posts are upserted by `source_url` (existing rows keep their status), never-actioned posts unseen for 45 days are pruned, and a digest of new contract-fit posts scoring at least `DIGEST_MIN_SCORE` is sent once each (to the Discord webhook; by email only if an email provider is set up). Scores shown in the UI are recomputed in the browser, because freshness decays with time. Without the table, the radar fetches live in the browser as before.
- **Dismissed and imported posts** are stored in `radar_items.status` (shared across devices) in stored mode, and in `localStorage` (`radar_dismissed_v1`) in live mode. Imported posts are also recognised by `crm_leads.source_url` (or, for older leads, the `Post URL:` line in the lead's notes).
- **Pitch drafts** (`utils/pitch.js`) are built in the browser from the lead: they open with the specific post (Hacker News post, job listing, inbound quote, or an App Store rating/update fact), state the engagement model (scoped projects, fixed hours or a light retainer alongside other clients), and make no invented claims (no metrics, timelines or client counts). Radar cards with an email open a ready-to-send `mailto:` draft; the lead drawer offers 3 angles × 3 tones.
- **Follow-up cadence** (`pages/admin/crm/crmCadence.js`): logging an outreach activity (email, LinkedIn, call) sets the next follow-up automatically (+3, +7, then +14 days; no automatic follow-up after the third) and moves a new lead to Contacted. Logging **Reply Received** stops the sequence, marks the lead hot, and schedules a response for the next day. Quick stage moves on the Kanban are written to the lead's timeline.
- **App Rescue Scanner** (prototype, `api/appStoreClient.js` + `RescueScanner.jsx`): searches Apple's public iTunes Search API from the browser and ranks apps by rescue signals (low or falling rating, months since last update, size of user base, a publisher website to enrich). Results are a lead list to check by hand; "Add to CRM" imports the app with its rating and update date in the notes.
- **Reddit and the FlutterFlow forum** are not ingested: Reddit's Data API requires prior approval (and a paid agreement for commercial use), and the forum has no feed. They are one-click search links under *Search Links*.
- **Apollo enrichment** (`apolloClient.js` → `apollo-proxy`): "Find Decision-Maker & Verified Email" from `LeadDetailDrawer` and `ClientRadar`.
- **AI Cold Pitch Engine** (`aiClient.js`): providers are Ollama Cloud, Ollama Local (direct to the daemon or a tunnel — this path is browser → daemon, not through the Edge Function), Groq (Llama 3.3 70B), OpenAI/custom, or the zero-API algorithmic templates (default). Output is 3 angles (Rescue & Refactor, Rapid MVP Delivery, Architecture Advisory) × 3 tones (Senior Engineer, Pragmatic Partner, Direct & Punchy). Keys are set in Settings, API Integrations: Groq, OpenAI and Ollama Local calls go straight from the browser (keys in `localStorage`, per browser); only Ollama Cloud goes through the `ai-proxy` function (the key is still kept in the browser and sent with each request; nothing is stored server-side). Ollama Cloud models offered: `deepseek-v4.1-flash`, `gemma4:31b`, `mistral-large-4`, `llama3.2`.

## Visitor linking

`page_views.session_key` is a random per-browser ID (`utils/visitor.js`, `localStorage` key `__pv_session`). It is linked to a person only when they submit the quote form (the ID is saved in `quote_requests.visitor_id`; `quote-notify` and "Convert to deal" copy it into `visitor_links`) or open a tracked link from a pitch (`/projects?ref=<16-hex token>`, where the token is `crm_leads.track_token`; the browser calls the `link_visitor` RPC once and the `ref` parameter is removed from the address bar). Admin screens show the history through `VisitHistory`, which reads `page_views` for the linked IDs. Tracking is off for visitors who opt out on `/privacy` or send Do Not Track. There is no fingerprinting or IP lookup. Retention: unlinked views 90 days, linked 365 days (weekly `pg_cron` job). **The `/privacy` notice describes this behaviour; keep it accurate when tracking changes.**
