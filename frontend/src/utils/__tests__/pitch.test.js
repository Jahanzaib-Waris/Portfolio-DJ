import { describe, expect, it } from 'vitest'
import { PORTFOLIO_URL, buildMailto, buildPitch, portfolioUrlFor } from '../pitch'

const lead = { name: 'Ada Lovelace', company: 'Acme', job_title: 'Flutter developer', source: 'hacker_news', notes: '' }

describe('buildPitch', () => {
  it('builds a subject, body and short inmail for every angle and tone', () => {
    for (const angle of ['rescue', 'mvp', 'scale']) {
      for (const tone of ['senior', 'consultant', 'punchy']) {
        const p = buildPitch({ lead, angle, tone })
        expect(p.subject).toContain('Acme')
        expect(p.body).toContain('Hi Ada,')
        expect(p.body).toContain(PORTFOLIO_URL)
        expect(p.inmail.length).toBeLessThanOrEqual(300)
      }
    }
  })

  it('states the engagement model and never reads as a job application', () => {
    const { body } = buildPitch({ lead })
    expect(body).toMatch(/independent engineer/)
    expect(body).toMatch(/alongside other clients/)
    expect(body).not.toMatch(/apply|application for|resume/i)
  })

  it('invents no metrics or results', () => {
    for (const tone of ['senior', 'consultant', 'punchy']) {
      const { body } = buildPitch({ lead, tone })
      expect(body).not.toMatch(/\d+\s*%/)
      expect(body).not.toMatch(/\b\d[\d,]*\s*(users|downloads|clients|apps)\b/i)
      expect(body).not.toMatch(/\bin \d+ (days|weeks)\b/i)
    }
  })

  it('refers to where the lead really came from', () => {
    expect(buildPitch({ lead }).body).toMatch(/Hacker News/)
    expect(buildPitch({ lead: { ...lead, source: 'job_board' } }).body).toMatch(/your listing/)
    expect(buildPitch({ lead: { ...lead, source: 'website_inbound' } }).body).toMatch(/Thanks for getting in touch/)
    expect(buildPitch({ lead: { company: 'Zed' } }).body).toMatch(/came across Zed/)
  })

  it('uses only the rating facts that are in the notes', () => {
    const notes = 'App Store rating: 3.2 (1,204 ratings)\nLast updated: 2025-01-02'
    const p = buildPitch({ lead: { ...lead, source: 'app_rescue', job_title: 'App Rescue: Foo', notes } })
    expect(p.body).toContain('rated 3.2 across 1,204 ratings and was last updated on 2025-01-02')
  })

  it('falls back safely for missing data', () => {
    const p = buildPitch({ lead: {}, angle: 'nope', tone: 'nope' })
    expect(p.body).toContain('Hi there,')
    expect(p.subject).toContain('your team')
    expect(buildPitch({ lead: { name: 'Hiring Team' } }).body).toContain('Hi there,')
  })
})

describe('tracked portfolio link', () => {
  it('adds ?ref= only for a valid 16-character hex token', () => {
    expect(portfolioUrlFor('0123456789abcdef')).toBe(`${PORTFOLIO_URL}?ref=0123456789abcdef`)
    for (const bad of ['', 'xyz', '0123456789ABCDEF', '0123456789abcdef0', '../x']) {
      expect(portfolioUrlFor(bad)).toBe(PORTFOLIO_URL)
    }
  })
})

describe('buildMailto', () => {
  it('encodes the draft and refuses an empty address', () => {
    const link = buildMailto('a@b.co', { subject: 'Hi & bye', body: 'Line 1\nLine 2' })
    expect(link).toBe('mailto:a@b.co?subject=Hi%20%26%20bye&body=Line%201%0ALine%202')
    expect(buildMailto('', { subject: 's', body: 'b' })).toBeNull()
  })
})
