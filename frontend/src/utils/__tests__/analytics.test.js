import { afterEach, describe, expect, it, vi } from 'vitest'

// The ID is read at import time, so set it first; the result must not depend on the local .env.
const load = async (id) => {
  vi.stubEnv('VITE_GA_MEASUREMENT_ID', id)
  vi.resetModules()
  return import('../analytics')
}

describe('Google Analytics gate', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('accepts only GA4 measurement IDs', async () => {
    const { isValidMeasurementId } = await load('')
    expect(isValidMeasurementId('G-ABC123XYZ9')).toBe(true)
    for (const bad of ['', undefined, 'UA-12345-1', 'GTM-ABC1234', 'G-', 'g-abc123xyz9', 'G-ABC 123', 'G-ABC123XYZ9"><script>']) {
      expect(isValidMeasurementId(bad), String(bad)).toBe(false)
    }
  })
  it('stays off and asks nothing when no ID is configured', async () => {
    const { gaAllowed, getGaConsent, shouldAskGaConsent } = await load('')
    expect(gaAllowed()).toBe(false)
    expect(shouldAskGaConsent()).toBe(false)
    expect(getGaConsent()).toBeNull()
  })
  it('asks first, and still sends nothing before consent, when an ID is configured', async () => {
    const { gaAllowed, shouldAskGaConsent } = await load('G-ABC123XYZ9')
    expect(shouldAskGaConsent()).toBe(true)
    expect(gaAllowed()).toBe(false)
  })
})
