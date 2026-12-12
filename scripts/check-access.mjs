#!/usr/bin/env node
// What can a visitor with only the public anon key do? Run from the repo root:
//   node scripts/check-access.mjs
// Reads frontend/.env. Every write it tries is incomplete or invalid on purpose, so even a
// broken policy would not save a row (an open upload policy would leave one small file).
// It does not cover a signed-in user without the admin role.
import { readFileSync } from 'node:fs'

const env = Object.fromEntries(
  readFileSync(new URL('../frontend/.env', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]),
)
const URL_ = env.VITE_SUPABASE_URL
const KEY = env.VITE_SUPABASE_ANON_KEY
const SITE = 'https://jerry-dev-studio.web.app'

let failed = 0
const check = (name, ok, got) => {
  if (!ok) failed++
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok ? '' : `  (got ${got})`}`)
}

async function call(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(URL_ + path, {
    method,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...headers },
    body: body && JSON.stringify(body),
  })
  const text = await res.text()
  let data = null
  try {
    data = JSON.parse(text)
  } catch {
    // not JSON
  }
  return { status: res.status, data, headers: res.headers }
}

const denied = (r) => r.status === 401 || r.status === 403 || r.data?.code === '42501'
const show = (r) => `${r.status} ${r.data?.code ?? ''}`

// Private tables: refused, or no rows.
for (const t of ['crm_leads', 'crm_activities', 'radar_items', 'visitor_links', 'quote_requests', 'page_views']) {
  const r = await call(`/rest/v1/${t}?select=*&limit=1`)
  check(`cannot read ${t}`, denied(r) || (Array.isArray(r.data) && r.data.length === 0), show(r))
}

// Public content loads, and only published posts.
const posts = await call('/rest/v1/blog_posts?select=is_published,published_date')
const today = new Date(Date.now() + 14 * 3600000).toISOString().slice(0, 10) // latest date anywhere on earth
check('sees published posts only', posts.data?.length > 0 && posts.data.every((p) => p.is_published && p.published_date <= today), show(posts))

// No writes to content or private tables.
for (const t of ['profiles', 'skills', 'blog_posts', 'projects', 'site_branding', 'site_theme', 'crm_leads', 'radar_items', 'visitor_links']) {
  const r = await call(`/rest/v1/${t}`, { method: 'POST', body: {} })
  check(`cannot insert into ${t}`, denied(r), show(r))
}

// Public forms: callers cannot pick the id.
for (const t of ['quote_requests', 'page_views']) {
  const r = await call(`/rest/v1/${t}`, { method: 'POST', body: { id: -1 } })
  check(`cannot choose the id in ${t}`, denied(r), show(r))
}

for (const fn of ['get_analytics_summary', 'cleanup_old_page_views']) {
  const r = await call(`/rest/v1/rpc/${fn}`, { method: 'POST', body: {} })
  check(`cannot run ${fn}`, denied(r), show(r))
}

const up = await call('/storage/v1/object/media/_access-test/anon.txt', { method: 'POST', body: {}, headers: { 'Content-Type': 'text/plain' } })
check('cannot upload files', up.status >= 400 && /security|unauthori|not authorized|mime|policy/i.test(JSON.stringify(up.data)), show(up))

{
  const r = await call('/functions/v1/quote-submit', { method: 'POST', body: { name: 'x', email: 'x@example.com' } })
  check('quote-submit refuses a request without a spam-check token', r.status === 400 || r.status === 503, show(r))
  // Oversized name: if an insert were somehow allowed it would still fail the length check, so no row is created.
  // After the revoke the table itself refuses (permission denied); before it, row security refuses with another message.
  const direct = await call('/rest/v1/quote_requests', { method: 'POST', body: { name: 'x'.repeat(200), email: 'x@example.com' }, headers: { Prefer: 'return=minimal' } })
  check('quote_requests refuses direct inserts', (direct.status === 401 || direct.status === 403) && /permission denied/i.test(JSON.stringify(direct.data)), show(direct))
}
for (const fn of ['apollo-proxy', 'quote-notify', 'radar-ingest']) {
  const r = await call(`/functions/v1/${fn}`, { method: 'POST', body: {} })
  check(`${fn} refuses anonymous calls`, r.status === 401, show(r))
}
for (const fn of ['apollo-proxy', 'radar-ingest']) {
  const r = await call(`/functions/v1/${fn}`, { method: 'OPTIONS', headers: { Origin: 'https://example.com' } })
  check(`${fn} blocks other websites`, !r.headers.get('access-control-allow-origin'), r.headers.get('access-control-allow-origin'))
}

const auth = await call('/auth/v1/settings')
check('public sign-up is off', auth.data?.disable_signup === true, show(auth))
check('anonymous sign-in is off', !auth.data?.external?.anonymous_users, show(auth))

const page = await fetch(`${SITE}/admin/login?cb=${Date.now()}`)
for (const h of ['x-frame-options', 'content-security-policy', 'x-content-type-options', 'referrer-policy']) {
  check(`site sends ${h}`, Boolean(page.headers.get(h)), 'missing')
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed')
process.exit(failed ? 1 : 0)
