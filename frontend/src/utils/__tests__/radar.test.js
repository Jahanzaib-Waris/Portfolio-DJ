import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  classifyEngagement,
  computeOpportunityScore,
  detectTechStack,
  formatTimeAgo,
  matchesFreshnessWindow,
} from '../../../../supabase/functions/_shared/radar/scoring.js'
import { decodeHtmlEntities, extractEmail, extractWebsite, stripHtml } from '../../../../supabase/functions/_shared/radar/text.js'

const NOW = new Date('2026-12-12T12:00:00Z')
const ago = (hours) => new Date(NOW.getTime() - hours * 3600 * 1000).toISOString()

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

describe('classifyEngagement', () => {
  it('accepts contract, freelance and part-time work', () => {
    for (const t of ['Freelance Flutter developer', 'Part-time contractor, 20 hours', 'Fixed-price project', 'Retainer for app support']) {
      expect(classifyEngagement({ title: t }).fit).toBe('fit')
    }
  })
  it('rejects exclusive employment', () => {
    for (const t of ['Full-time Flutter engineer', 'W-2 employee, health insurance and 401(k)', 'Contract-to-hire developer', 'Permanent role, 40 hours a week']) {
      expect(classifyEngagement({ title: t }).fit).toBe('not_fit')
    }
  })
  it('does not call contract wording a fit when an employment red flag is present', () => {
    expect(classifyEngagement({ title: 'Contract developer', description: 'W2 only, benefits included' }).fit).toBe('not_fit')
  })
  it('says unclear when the post does not say', () => {
    expect(classifyEngagement({ title: 'Flutter developer needed' }).fit).toBe('unclear')
  })
})

describe('computeOpportunityScore', () => {
  const base = { title: 'Freelance FlutterFlow developer', email: 'a@b.co', date: ago(2) }

  it('scores a fresh, reachable, on-stack contract post as top priority', () => {
    const r = computeOpportunityScore(base)
    expect(r.breakdown).toEqual({ freshness: 30, reachability: 15, techMatch: 25, dealIntent: 30 })
    expect(r.score).toBe(100)
    expect(r.tier).toBe('hot')
  })
  it('never exceeds 100 or drops below 0', () => {
    for (const item of [base, {}, { title: 'Full-time', date: ago(9999) }]) {
      const { score } = computeOpportunityScore(item)
      expect(score).toBeGreaterThanOrEqual(0)
      expect(score).toBeLessThanOrEqual(100)
    }
  })
  it('decays with age and marks old posts stale', () => {
    expect(computeOpportunityScore({ ...base, date: ago(18) }).breakdown.freshness).toBe(26)
    expect(computeOpportunityScore({ ...base, date: ago(30) }).breakdown.freshness).toBe(19)
    expect(computeOpportunityScore({ ...base, date: ago(24 * 5) }).breakdown.freshness).toBe(12)
    const old = computeOpportunityScore({ ...base, date: ago(24 * 40) })
    expect(old.isStale).toBe(true)
    expect(old.tier).toBe('low')
    expect(old.tierLabel).toBe('Stale Lead')
  })
  it('ranks reachability: email, decision maker, website, nothing', () => {
    const r = (extra) => computeOpportunityScore({ title: 'x', ...extra }).breakdown.reachability
    expect(r({ email: 'a@b.co' })).toBe(15)
    expect(r({ decisionMaker: 'Ann' })).toBe(13)
    expect(r({ website: 'https://a.io' })).toBe(8)
    expect(r({})).toBe(2)
  })
  it('never rates a full-time post above the low tier', () => {
    const r = computeOpportunityScore({ ...base, title: 'Full-time FlutterFlow employee' })
    expect(r.engagement.fit).toBe('not_fit')
    expect(r.tier).toBe('low')
    expect(r.tierLabel).toBe('Not a fit')
  })
  it('never rates a stale post as a strong match, even with a perfect other score', () => {
    const r = computeOpportunityScore({ ...base, date: ago(24 * 40) })
    expect(r.score).toBe(70)
    expect(r.tier).toBe('low')
  })
  it('weights tech match by studio focus', () => {
    const t = (title) => computeOpportunityScore({ title }).breakdown.techMatch
    expect(t('Flutter app')).toBe(25)
    expect(t('iOS developer')).toBe(18)
    expect(t('Supabase backend')).toBe(12)
    expect(t('Accountant')).toBe(5)
  })
})

describe('time helpers', () => {
  it('formats relative times', () => {
    expect(formatTimeAgo(undefined)).toBe('Recent')
    expect(formatTimeAgo('not a date')).toBe('Recent')
    expect(formatTimeAgo(ago(0))).toBe('1m ago')
    expect(formatTimeAgo(ago(3))).toBe('3h ago')
    expect(formatTimeAgo(ago(24))).toBe('1d ago')
    expect(formatTimeAgo(ago(24 * 5))).toBe('5d ago')
    expect(formatTimeAgo(ago(24 * 21))).toBe('3w ago')
  })
  it('filters by freshness window', () => {
    expect(matchesFreshnessWindow(ago(23), '24h')).toBe(true)
    expect(matchesFreshnessWindow(ago(25), '24h')).toBe(false)
    expect(matchesFreshnessWindow(ago(24 * 6), '7d')).toBe(true)
    expect(matchesFreshnessWindow(ago(24 * 15), '14d')).toBe(false)
    expect(matchesFreshnessWindow(ago(24 * 99), 'all')).toBe(true)
    expect(matchesFreshnessWindow(undefined, '24h')).toBe(true)
  })
})

describe('detectTechStack', () => {
  it('lists only the technologies that appear', () => {
    expect(detectTechStack({ title: 'FlutterFlow + Supabase, some React Native' })).toEqual(['FlutterFlow', 'React Native', 'Supabase'])
    expect(detectTechStack({ title: 'React dashboard' })).toEqual(['React'])
    expect(detectTechStack({ title: 'Cooking' })).toEqual([])
  })
})

describe('radar text helpers', () => {
  it('decodes entities', () => {
    expect(decodeHtmlEntities('a &amp; b &#47; c &#x2F; d &nbsp;e &bogus;')).toBe('a & b / c / d  e &bogus;')
  })
  it('strips HTML and keeps lines', () => {
    expect(stripHtml('<p>One</p><p>Two<br>Three</p><ul><li>Item</li></ul>')).toBe('One\n\nTwo\nThree\n\n• Item')
  })
  it('finds emails, including obfuscated ones', () => {
    expect(extractEmail('mail jobs@acme.io now')).toBe('jobs@acme.io')
    expect(extractEmail('jobs [at] acme [dot] io')).toBe('jobs@acme.io')
    expect(extractEmail('no address here')).toBeNull()
  })
  it('finds the company website and skips Hacker News links', () => {
    expect(extractWebsite('<a href="https://acme.io/jobs">x</a>')).toBe('https://acme.io/jobs')
    expect(extractWebsite('', 'see https://acme.io/jobs, thanks')).toBe('https://acme.io/jobs')
    expect(extractWebsite('<a href="https://news.ycombinator.com/item?id=1">x</a>')).toBe('')
  })
})
