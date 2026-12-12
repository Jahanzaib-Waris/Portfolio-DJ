// Row-security tests. The real supabase/*.sql files are loaded into an in-memory Postgres (PGlite)
// with small stand-ins for Supabase's auth/storage parts, then queried as anon, a signed-in
// non-admin, and an admin. No network, no production data.
import fs from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const sqlDir = new URL('../../../../supabase/', import.meta.url)
const read = (f) => fs.readFileSync(new URL(f, sqlDir), 'utf8')

const STUBS = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub','')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid default gen_random_uuid() primary key, bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
grant all on all tables in schema storage to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
`

const CLAIMS = {
  anon: { role: 'anon' },
  user: { role: 'authenticated', sub: '00000000-0000-0000-0000-000000000001', app_metadata: {} },
  // user_metadata can be edited by the user, so it must never grant admin.
  fakeAdmin: { role: 'authenticated', sub: '00000000-0000-0000-0000-000000000002', user_metadata: { role: 'admin' }, app_metadata: {} },
  admin: { role: 'authenticated', sub: '00000000-0000-0000-0000-000000000003', app_metadata: { role: 'admin' } },
  service: { role: 'service_role' },
}
const PG_ROLE = { anon: 'anon', user: 'authenticated', fakeAdmin: 'authenticated', admin: 'authenticated', service: 'service_role' }

let db

/** Runs one statement as the given caller and always switches back to the owner. */
async function as(who, sql, params) {
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(CLAIMS[who])])
  await db.exec(`set role ${PG_ROLE[who]}`)
  try {
    return await db.query(sql, params)
  } finally {
    await db.exec('reset role')
  }
}
const denied = (who, sql, params, re = /permission denied|row-level security|Unauthorized/i) =>
  expect(as(who, sql, params)).rejects.toThrow(re)
const rows = async (who, sql, params) => (await as(who, sql, params)).rows

beforeAll(async () => {
  db = new PGlite()
  await db.exec(STUBS)
  await db.exec(read('schema.sql'))
  await db.exec(read('radar.sql'))
  // pg_cron does not exist locally; the retention function itself is still tested.
  await db.exec(read('visitors.sql').split('-- 6. Run the cleanup')[0])
}, 60000)

afterAll(() => db?.close())

async function reset() {
  await db.exec(`
    truncate public.quote_requests, public.page_views, public.blog_posts, public.crm_leads, public.visitor_links restart identity cascade;
    insert into public.blog_posts (title, slug, is_published, published_date) values
      ('Live', 'live', true, current_date - 1),
      ('Draft', 'draft', false, current_date - 1),
      ('Scheduled', 'later', true, current_date + 30);
    insert into public.quote_requests (name, email, project_details) values ('A', 'a@b.co', 'secret details');
    insert into public.crm_leads (name, email) values ('Lead', 'lead@x.co');
  `)
}

describe('anonymous visitor', () => {
  beforeAll(reset)

  it('sees only published, already-dated posts', async () => {
    const r = await rows('anon', 'select slug from public.blog_posts order by slug')
    expect(r.map((x) => x.slug)).toEqual(['live'])
  })
  it('can read the public content tables', async () => {
    for (const t of ['profiles', 'skills', 'projects', 'site_branding', 'site_theme']) {
      await as('anon', `select * from public.${t}`)
    }
  })
  it('cannot read private tables', async () => {
    for (const t of ['quote_requests', 'page_views', 'crm_leads', 'crm_activities', 'radar_items', 'visitor_links']) {
      await denied('anon', `select * from public.${t}`)
    }
  })
  it('cannot write public content', async () => {
    await denied('anon', `insert into public.blog_posts (title, slug) values ('x','x')`)
    await denied('anon', `update public.blog_posts set title = 'x'`)
    await denied('anon', `delete from public.blog_posts`)
    await denied('anon', `update public.site_theme set id = id`)
  })
  it('cannot insert quote requests directly (they go through quote-submit)', async () => {
    await denied('anon', `insert into public.quote_requests (name, email, project_details) values ('n','n@n.co','d')`, [], /permission denied/)
    await denied('user', `insert into public.quote_requests (name, email, project_details) values ('n','n@n.co','d')`, [], /permission denied/)
  })
  it('can send a page view, but cannot choose its id or timestamp', async () => {
    await as('anon', `insert into public.page_views (path, referrer, is_blog_post, slug, session_key) values ('/x','','f','','s')`)
    await denied('anon', `insert into public.page_views (id, path) values (999, '/x')`, [], /permission denied/)
    await denied('anon', `insert into public.page_views (path, created_at) values ('/x', now() - interval '99 days')`, [], /permission denied/)
  })
  it('cannot call admin or internal functions', async () => {
    await denied('anon', `select public.get_analytics_summary(7)`)
    await denied('anon', `select public.cleanup_old_page_views(90)`)
    await denied('anon', `select public.cap_public_inserts()`)
  })
  it('cannot read or write storage objects', async () => {
    await db.exec(`insert into storage.objects (bucket_id, name) values ('media', 'a.png')`)
    expect(await rows('anon', 'select * from storage.objects')).toHaveLength(0)
    await denied('anon', `insert into storage.objects (bucket_id, name) values ('media', 'b.png')`)
  })
})

describe('signed-in user who is not an admin', () => {
  beforeAll(reset)

  it('gets no private rows', async () => {
    for (const t of ['quote_requests', 'page_views', 'crm_leads', 'crm_activities', 'radar_items', 'visitor_links']) {
      expect(await rows('user', `select * from public.${t}`), t).toHaveLength(0)
    }
  })
  it('sees only published posts, like a visitor', async () => {
    expect((await rows('user', 'select slug from public.blog_posts')).map((x) => x.slug)).toEqual(['live'])
  })
  it('cannot insert, change or delete anything', async () => {
    await denied('user', `insert into public.blog_posts (title, slug) values ('x','x')`)
    expect(await rows('user', `update public.blog_posts set title = 'x' returning id`)).toHaveLength(0)
    expect(await rows('user', `delete from public.blog_posts returning id`)).toHaveLength(0)
    expect(await rows('user', `update public.quote_requests set name = 'x' returning id`)).toHaveLength(0)
    await denied('user', `insert into public.crm_leads (name) values ('x')`)
  })
  it('cannot call admin functions', async () => {
    await denied('user', `select public.get_analytics_summary(7)`, [], /Unauthorized/)
    await denied('user', `select public.cleanup_old_page_views(90)`, [], /Unauthorized/)
  })
  it('cannot read storage', async () => {
    expect(await rows('user', 'select * from storage.objects')).toHaveLength(0)
  })
  it('is not made admin by user_metadata, which the user can edit', async () => {
    expect(await rows('fakeAdmin', 'select * from public.quote_requests')).toHaveLength(0)
    await denied('fakeAdmin', `select public.get_analytics_summary(7)`, [], /Unauthorized/)
    await denied('fakeAdmin', `insert into public.blog_posts (title, slug) values ('x','x')`)
  })
})

describe('admin', () => {
  beforeAll(reset)

  it('reads private data and unpublished posts', async () => {
    expect(await rows('admin', 'select * from public.quote_requests')).toHaveLength(1)
    expect(await rows('admin', 'select * from public.crm_leads')).toHaveLength(1)
    expect(await rows('admin', 'select * from public.blog_posts')).toHaveLength(3)
  })
  it('creates, edits and deletes posts', async () => {
    await as('admin', `insert into public.blog_posts (title, slug) values ('New', 'new')`)
    expect(await rows('admin', `update public.blog_posts set title = 'Edited' where slug = 'new' returning id`)).toHaveLength(1)
    expect(await rows('admin', `delete from public.blog_posts where slug = 'new' returning id`)).toHaveLength(1)
  })
  it('runs the analytics summary and the retention cleanup', async () => {
    const [{ get_analytics_summary: s }] = await rows('admin', 'select public.get_analytics_summary(7)')
    expect(s).toBeTruthy()
    await as('admin', 'select public.cleanup_old_page_views(90)')
  })
  it('can read and upload storage objects', async () => {
    expect((await rows('admin', 'select * from storage.objects')).length).toBeGreaterThan(0)
    await as('admin', `insert into storage.objects (bucket_id, name) values ('media', 'c.png')`)
  })
  it('cannot upload a file type outside the allowed list (bucket config)', async () => {
    const [b] = await rows('admin', `select allowed_mime_types, file_size_limit from storage.buckets where id = 'media'`)
    for (const bad of ['text/html', 'application/javascript', 'application/octet-stream']) {
      expect(b.allowed_mime_types).not.toContain(bad)
    }
    expect(Number(b.file_size_limit)).toBeLessThanOrEqual(10 * 1024 * 1024)
  })
})

describe('limits on public inserts', () => {
  beforeAll(reset)

  it('refuses the 11th enquiry in an hour', async () => {
    await db.exec(`truncate public.quote_requests cascade`)
    const ins = `insert into public.quote_requests (name, email, project_details) values ('n','n@n.co','d')`
    for (let i = 0; i < 10; i++) await as('service', ins)
    await denied('service', ins, [], /too many enquiries/)
  })
  it('silently drops page views past 300 an hour', async () => {
    await db.exec(`truncate public.page_views cascade`)
    await db.exec(`insert into public.page_views (path) select '/x' from generate_series(1, 300)`)
    await as('anon', `insert into public.page_views (path) values ('/over')`)
    const [{ n }] = (await db.query(`select count(*)::int n from public.page_views`)).rows
    expect(n).toBe(300)
  })
  it('rejects oversized fields and script-type links', async () => {
    await db.exec(`truncate public.quote_requests cascade`)
    await expect(db.query(`insert into public.quote_requests (name, email, project_details) values (repeat('x', 121), 'a@b.co', 'd')`)).rejects.toThrow(/quote_requests_lengths/)
    await expect(db.query(`insert into public.quote_requests (name, email, project_details, project_link) values ('n','a@b.co','d','JavaScript:alert(1)')`)).rejects.toThrow(/quote_requests_link_scheme/)
    await expect(db.query(`insert into public.quote_requests (name, email, project_details, project_link) values ('n','a@b.co','d',' data:text/html,x')`)).rejects.toThrow(/quote_requests_link_scheme/)
    await db.query(`insert into public.quote_requests (name, email, project_details, project_link) values ('n','a@b.co','d','https://ok.example')`)
  })
})

describe('visitor linking', () => {
  beforeAll(reset)

  it('links a visitor only for a real token and a well-formed visitor id', async () => {
    const [{ track_token: token }] = await rows('admin', 'select track_token from public.crm_leads limit 1')
    await as('anon', `select public.link_visitor($1, 's_abcdef12')`, [token])
    await as('anon', `select public.link_visitor('0000000000000000', 's_abcdef12')`)
    await as('anon', `select public.link_visitor($1, 'not valid')`, [token])
    await as('anon', `select public.link_visitor('bad', 's_abcdef12')`)
    const linked = await rows('admin', 'select visitor_id from public.visitor_links')
    expect(linked).toEqual([{ visitor_id: 's_abcdef12' }])
  })
  it('gives the same answer for a known and an unknown token (nothing to probe)', async () => {
    const [{ track_token: token }] = await rows('admin', 'select track_token from public.crm_leads limit 1')
    const known = await as('anon', `select public.link_visitor($1, 's_zzzzzz99') as r`, [token])
    const unknown = await as('anon', `select public.link_visitor('0000000000000000', 's_zzzzzz98') as r`)
    expect(known.rows).toEqual(unknown.rows)
  })
})
