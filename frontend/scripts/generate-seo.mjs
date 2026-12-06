// Writes public/sitemap.xml and public/feed.xml from the published blog posts and the
// prototype registry. Runs before every build (`prebuild`). If Supabase cannot be reached,
// the existing files are kept and the build carries on.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SITE = 'https://jerry-dev-studio.web.app'
const FEED_LIMIT = 20

// Vite exposes .env to the app only; read it here for the two public values.
function readEnv() {
  const env = { ...process.env }
  const file = join(root, '.env')
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
      if (m && !(m[1] in env)) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
    }
  }
  return env
}

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const day = (d) => new Date(d).toISOString().slice(0, 10)
const rfc822 = (d) => new Date(d).toUTCString()

// Date posts become visible: the same rule the site and RLS use (published_date <= today).
const today = () => new Date().toISOString().slice(0, 10)

export async function fetchPosts(url, key) {
  const q = new URLSearchParams({
    select: 'title,slug,category,excerpt,published_date,updated_at',
    is_published: 'eq.true',
    published_date: `lte.${today()}`,
    order: 'published_date.desc',
  })
  const res = await fetch(`${url}/rest/v1/blog_posts?${q}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error(`Supabase answered ${res.status}`)
  return res.json()
}

function prototypeSlugs() {
  const src = readFileSync(join(root, 'src/prototypes/registry.js'), 'utf8')
  return [...src.matchAll(/slug:\s*'([a-z0-9-]+)'/g)].map((m) => m[1])
}

export function buildSitemap(posts, slugs) {
  const newest = posts.length ? day(posts[0].published_date) : today()
  const entry = (path, { lastmod, changefreq, priority }) =>
    `  <url>\n    <loc>${SITE}${path}</loc>\n${lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : ''}    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`
  const urls = [
    entry('/', { lastmod: newest, changefreq: 'weekly', priority: '1.0' }),
    entry('/solutions', { lastmod: newest, changefreq: 'weekly', priority: '0.9' }),
    entry('/projects', { changefreq: 'monthly', priority: '0.8' }),
    entry('/blogs', { lastmod: newest, changefreq: 'daily', priority: '0.8' }),
    ...posts.map((p) =>
      entry(`/blogs/${esc(p.slug)}`, {
        lastmod: day(new Date(Math.max(new Date(p.updated_at || 0), new Date(p.published_date)))), // edits after publishing count
        changefreq: 'monthly',
        priority: '0.8',
      }),
    ),
    entry('/prototypes', { changefreq: 'monthly', priority: '0.8' }),
    ...slugs.map((s) => entry(`/prototypes/${s}`, { changefreq: 'monthly', priority: '0.6' })),
    entry('/privacy', { changefreq: 'yearly', priority: '0.3' }),
  ]
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
}

export function buildFeed(posts) {
  const items = posts.slice(0, FEED_LIMIT).map((p) => {
    const link = `${SITE}/blogs/${esc(p.slug)}`
    return `  <item>
    <title>${esc(p.title)}</title>
    <link>${link}</link>
    <guid>${link}</guid>
    <pubDate>${rfc822(`${day(p.published_date)}T09:00:00Z`)}</pubDate>
    <description>${esc(p.excerpt)}</description>
    <category>${esc(p.category)}</category>
  </item>`
  })
  // Newest post date, not "now", so rebuilding without new posts leaves the file unchanged.
  const built = posts.length ? rfc822(`${day(posts[0].published_date)}T09:00:00Z`) : rfc822(`${today()}T09:00:00Z`)
  return `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>Jerry Dev Studio — FlutterFlow &amp; Mobile Engineering Blog</title>
  <link>${SITE}/blogs</link>
  <description>Practical FlutterFlow fixes, custom Dart code snippets, and architectural guides from Jerry Dev Studio.</description>
  <language>en-us</language>
  <lastBuildDate>${built}</lastBuildDate>
  <atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml" />

${items.join('\n\n')}
</channel>
</rss>
`
}

async function main() {
  const env = readEnv()
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_ANON_KEY
  try {
    if (!url || !key) throw new Error('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY not set')
    const posts = await fetchPosts(url, key)
    // An empty list usually means a blocked request, not a blog with no posts.
    if (!posts.length) throw new Error('no published posts returned')
    writeFileSync(join(root, 'public/sitemap.xml'), buildSitemap(posts, prototypeSlugs()))
    writeFileSync(join(root, 'public/feed.xml'), buildFeed(posts))
    console.log(`generate-seo: wrote sitemap.xml and feed.xml (${posts.length} posts)`)
  } catch (err) {
    console.warn(`generate-seo: kept the existing sitemap.xml and feed.xml (${err.message})`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
