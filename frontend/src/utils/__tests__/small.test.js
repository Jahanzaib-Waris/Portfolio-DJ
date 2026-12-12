import { describe, expect, it } from 'vitest'
import { csvCell } from '../csv'
import { safeUrl } from '../safeUrl'
import slugify from '../slugify'
import { localDateStr } from '../dates'
import buildPayload from '../buildPayload'
import { fieldErrorsFrom, formErrorFrom, messageFor } from '../apiErrors'

describe('csvCell', () => {
  it('quotes values and doubles inner quotes', () => {
    expect(csvCell('a "b" c')).toBe('"a ""b"" c"')
  })
  it('stops spreadsheet formulas', () => {
    for (const bad of ['=SUM(A1)', '+1', '-1', '@cmd', '\tx', '\rx']) {
      expect(csvCell(bad).startsWith(`"'`)).toBe(true)
    }
  })
  it('handles empty and missing values', () => {
    expect(csvCell(null)).toBe('""')
    expect(csvCell(undefined)).toBe('""')
    expect(csvCell(0)).toBe('"0"')
  })
})

describe('safeUrl', () => {
  it('allows http and https and adds https to bare domains', () => {
    expect(safeUrl('https://a.io/x')).toBe('https://a.io/x')
    expect(safeUrl('http://a.io')).toBe('http://a.io')
    expect(safeUrl('  example.com ')).toBe('https://example.com')
  })
  it('blocks script and other schemes', () => {
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,1', 'vbscript:x', 'mailto:a@b.c', 'file:///etc/passwd']) {
      expect(safeUrl(bad)).toBe('')
    }
  })
  it('returns an empty string for empty input', () => {
    expect(safeUrl('')).toBe('')
    expect(safeUrl(null)).toBe('')
  })
})

describe('slugify', () => {
  it('makes lowercase ascii slugs', () => {
    expect(slugify('Café & Crème: A Guide!')).toBe('cafe-creme-a-guide')
    expect(slugify('  --Hello   World--  ')).toBe('hello-world')
  })
  it('handles empty input and long titles', () => {
    expect(slugify('')).toBe('')
    expect(slugify(undefined)).toBe('')
    expect(slugify('a'.repeat(300)).length).toBe(220)
  })
})

describe('localDateStr', () => {
  it('uses the local calendar day, not UTC', () => {
    expect(localDateStr(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(localDateStr(new Date(2026, 11, 31, 0, 1))).toBe('2026-12-31')
  })
})

describe('buildPayload', () => {
  it('sends plain JSON without file fields when no new file is chosen', () => {
    expect(buildPayload({ a: 1 }, { image: null })).toEqual({ a: 1 })
  })
  it('clears removed files in JSON', () => {
    expect(buildPayload({ a: 1 }, {}, ['image'])).toEqual({ a: 1, image: null })
  })
  it('switches to multipart for a new file', () => {
    const file = new File(['x'], 'x.png')
    const data = buildPayload({ a: 1, b: null }, { image: file })
    expect(data).toBeInstanceOf(FormData)
    expect(data.get('a')).toBe('1')
    expect(data.get('b')).toBe('')
    expect(data.get('image')).toBe(file)
  })
})

describe('apiErrors', () => {
  it('reads field errors and messages', () => {
    const err = { response: { status: 400, data: { email: ['Bad'] } } }
    expect(fieldErrorsFrom(err)).toEqual({ email: ['Bad'] })
    expect(messageFor({ email: ['Bad'] }, 'email')).toBe('Bad')
    expect(messageFor({}, 'email')).toBeNull()
    expect(formErrorFrom(err)).toBeNull()
  })
  it('explains other failures', () => {
    expect(formErrorFrom({})).toBe('Cannot reach the server.')
    expect(formErrorFrom({ response: { status: 403, data: {} } })).toMatch(/permission/)
    expect(formErrorFrom({ response: { status: 413, data: {} } })).toMatch(/too large/)
    expect(formErrorFrom({ response: { status: 400, data: { detail: 'No' } } })).toBe('No')
  })
})
