import { supabase } from './supabase'

/**
 * apolloClient.js
 * Client-side integration for Apollo.io decision-maker discovery & contact enrichment.
 * Proxied via a Supabase Edge Function; the Apollo key is a function secret (APOLLO_API_KEY), never in the browser.
 */

const PROXY_ENDPOINT = 'https://fbeegpzrbocqgyxeqqtc.supabase.co/functions/v1/apollo-proxy'

/**
 * Helper to build authenticated headers for Supabase Edge Functions.
 */
async function getAuthHeaders() {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''
  return {
    'Content-Type': 'application/json',
    ...(anonKey ? { apikey: anonKey } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

/**
 * Extracts a clean domain hostname from a URL or raw string.
 * e.g. "https://www.flutterflow.io/pricing" -> "flutterflow.io"
 */
export function extractDomain(input = '') {
  if (!input) return ''
  let d = input.trim().toLowerCase()
  d = d.replace(/^https?:\/\//i, '')
  d = d.replace(/^www\./i, '')
  d = d.split('/')[0].split('?')[0].split('#')[0].trim()
  return d
}

/**
 * Tests connection to Apollo.io via proxy.
 */
export async function testApolloConnection() {
  const authHeaders = await getAuthHeaders()
  const res = await fetch(PROXY_ENDPOINT, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ action: 'test' }),
  })

  const data = await res.json().catch(() => ({}))

  if (!res.ok || !data.success) {
    const errMsg = data.error || `Verification failed with HTTP ${res.status}`
    throw new Error(errMsg)
  }

  return { success: true, message: data.message || 'Connected to Apollo.io!' }
}

/**
 * Queries Apollo.io for top decision maker (Founder, CEO, CTO, Head of Eng)
 * matching domain or company name, returning verified contact details.
 */
export async function enrichCompanyDecisionMaker({ domain, company }) {
  const clean = extractDomain(domain)
  const comp = (company || '').trim()

  if (!clean && !comp) {
    throw new Error('Please provide either a company website or company name to enrich.')
  }

  const authHeaders = await getAuthHeaders()
  const res = await fetch(PROXY_ENDPOINT, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      action: 'enrich',
      domain: clean,
      company: comp,
    }),
  })

  const data = await res.json().catch(() => ({}))

  if (!res.ok) {
    throw new Error(data.error || `Apollo enrichment failed with HTTP ${res.status}`)
  }

  if (!data.success) {
    throw new Error(data.error || 'No decision-makers found on Apollo for this company.')
  }

  return data.contact
}
