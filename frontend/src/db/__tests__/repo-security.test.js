// Static checks on the repo itself: things that must never be committed or shipped to the browser.
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = path.resolve(import.meta.dirname, '../../../..')
const files = execSync('git ls-files', { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean)
const text = (f) => fs.readFileSync(path.join(root, f), 'utf8')
const isText = (f) => /\.(js|jsx|mjs|ts|json|sql|md|toml|html|css|py|yml|yaml)$/.test(f) && !f.endsWith('package-lock.json') && !f.includes('__tests__')
const src = files.filter(isText).filter((f) => fs.existsSync(path.join(root, f)))

describe('secrets', () => {
  it('commits no .env file except the example', () => {
    const env = files.filter((f) => /(^|\/)\.env(\..+)?$/.test(f) && !f.endsWith('.env.example'))
    expect(env).toEqual([])
  })
  it('contains no private key, service-role JWT, or provider key', () => {
    const patterns = [
      /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
      /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/, // any JWT (anon key is read from .env, not committed)
      /\bsk-[A-Za-z0-9]{20,}/,
      /\bAIza[0-9A-Za-z_-]{35}\b/,
      /discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+/,
      /\bsb_secret_[A-Za-z0-9_-]{10,}/,
    ]
    const hits = src.flatMap((f) => patterns.filter((p) => p.test(text(f))).map((p) => `${f}: ${p}`))
    expect(hits).toEqual([])
  })
})

describe('browser code', () => {
  const browser = src.filter((f) => f.startsWith('frontend/src/'))
  it('never mentions the service-role key', () => {
    const bad = browser.filter((f) => /\.jsx?$/.test(f) && /service_role|SERVICE_ROLE/.test(text(f)))
    expect(bad).toEqual([])
  })
  it('reads only public VITE_ settings', () => {
    const vars = new Set(browser.flatMap((f) => [...text(f).matchAll(/import\.meta\.env\.(\w+)/g)].map((m) => m[1])))
    const allowed = new Set(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_TURNSTILE_SITE_KEY', 'VITE_GA_MEASUREMENT_ID', 'DEV', 'PROD', 'MODE', 'BASE_URL'])
    expect([...vars].filter((v) => !allowed.has(v))).toEqual([])
  })
  it('stores no keys or tokens in browser storage', () => {
    const bad = browser.filter((f) => /(local|session)Storage\.setItem\(\s*['"`][^'"`]*(api_?key|token|secret|password)/i.test(text(f)))
    expect(bad).toEqual([])
  })
  it('only injects HTML that is sanitized or generated from fixed icon names', () => {
    const bad = browser.flatMap((f) =>
      text(f)
        .split('\n')
        .filter((l) => l.includes('dangerouslySetInnerHTML') && !/DOMPurify|renderSvgIcon|clean\b/.test(l))
        .map((l) => `${f}: ${l.trim()}`),
    )
    expect(bad).toEqual([])
  })
  it('loads no fonts from a third party (that would send visitor IPs before consent)', () => {
    const pages = [...browser, 'frontend/index.html']
    expect(pages.filter((f) => /fonts\.(googleapis|gstatic)\.com/.test(text(f)))).toEqual([])
  })
  it('uses no eval or Function constructor', () => {
    expect(browser.filter((f) => /\beval\(|new Function\(/.test(text(f)))).toEqual([])
  })
})

describe('server code and hosting', () => {
  it('Edge Functions read secrets from the environment, never from literals', () => {
    const fns = src.filter((f) => /^supabase\/functions\/.*\.ts$/.test(f))
    const bad = fns.filter((f) => /(secret|api_?key|token)\s*[:=]\s*['"][A-Za-z0-9_-]{16,}['"]/i.test(text(f)))
    expect(bad).toEqual([])
  })
  it('every Edge Function that needs a login keeps verify_jwt on', () => {
    const cfg = text('supabase/config.toml')
    for (const name of ['apollo-proxy', 'quote-submit']) {
      const block = cfg.split(`[functions.${name}]`)[1]?.split('[')[0] ?? ''
      expect(block, name).not.toMatch(/verify_jwt\s*=\s*false/)
    }
  })
  it('every public table has row security switched on in schema.sql', () => {
    const sql = ['schema.sql', 'radar.sql', 'visitors.sql'].map((f) => text(`supabase/${f}`)).join('\n')
    const tables = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS public\.(\w+)/g)].map((m) => m[1])
    const missing = tables.filter((t) => !new RegExp(`ALTER TABLE (IF EXISTS )?public\\.${t} ENABLE ROW LEVEL SECURITY`, 'i').test(sql))
    expect(missing).toEqual([])
  })
  it('hosting sends the security headers', () => {
    const h = text('firebase.json')
    for (const name of ['X-Frame-Options', 'X-Content-Type-Options', 'Referrer-Policy', 'Content-Security-Policy']) {
      expect(h).toContain(name)
    }
  })
})
