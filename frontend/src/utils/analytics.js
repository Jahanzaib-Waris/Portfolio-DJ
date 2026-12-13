// Google Analytics 4, loaded only after the visitor says yes.
//
// Nothing is requested from Google until consent is stored as "granted". Do Not Track, the
// "Turn tracking off" choice on /privacy, and a missing or malformed measurement ID all keep it off.
// Ad features are switched off. The ID is public (it is visible in any page that uses GA), so it
// lives in frontend/.env as VITE_GA_MEASUREMENT_ID and is read at build time.
import { isTrackingAllowed } from './visitor'

const CONSENT_KEY = '__ga_consent'

export const isValidMeasurementId = (id) => /^G-[A-Z0-9]{6,14}$/.test(id || '')

export const gaMeasurementId = import.meta.env.VITE_GA_MEASUREMENT_ID || ''

/** True when a valid measurement ID was set at build time. */
export const gaConfigured = () => isValidMeasurementId(gaMeasurementId)

/** 'granted', 'denied', or null when the visitor has not chosen yet. */
export function getGaConsent() {
  try {
    const v = localStorage.getItem(CONSENT_KEY)
    return v === 'granted' || v === 'denied' ? v : null
  } catch {
    return null
  }
}

/** Whether Google Analytics may run right now. */
export const gaAllowed = () => gaConfigured() && isTrackingAllowed() && getGaConsent() === 'granted'

/** Whether the consent banner should be shown. */
export const shouldAskGaConsent = () => gaConfigured() && isTrackingAllowed() && getGaConsent() === null

let loaded = false

function loadGa() {
  if (typeof document === 'undefined' || !gaAllowed()) return false
  window[`ga-disable-${gaMeasurementId}`] = false
  if (loaded) return true
  loaded = true

  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() {
    // gtag.js only reads `arguments` objects; a plain array is silently ignored.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments)
  }
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaMeasurementId)}`
  document.head.appendChild(script)

  window.gtag('js', new Date())
  window.gtag('config', gaMeasurementId, {
    send_page_view: false, // sent per route change by gaPageView
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  })
  return true
}

function clearGaCookies() {
  const host = window.location.hostname
  const parts = host.split('.')
  const domains = ['', host, ...(parts.length > 2 ? [parts.slice(-2).join('.')] : [])]
  document.cookie.split(';').forEach((c) => {
    const name = c.split('=')[0].trim()
    if (!name.startsWith('_ga')) return
    domains.forEach((d) => {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ''}`
    })
  })
}

/** Stores the visitor's choice. Granting loads Google Analytics; denying stops it and removes its cookies. */
export function setGaConsent(granted) {
  try {
    localStorage.setItem(CONSENT_KEY, granted ? 'granted' : 'denied')
  } catch {
    // storage blocked: treat as denied for this page
    if (granted) return
  }
  if (granted) {
    loadGa()
  } else if (typeof window !== 'undefined') {
    if (gaConfigured()) window[`ga-disable-${gaMeasurementId}`] = true
    clearGaCookies()
  }
}

/** Sends a page view for a public route, if allowed. */
export function gaPageView(path) {
  if (!loadGa()) return
  window.gtag('event', 'page_view', {
    page_path: path,
    page_location: window.location.origin + path,
    page_title: document.title,
  })
}
