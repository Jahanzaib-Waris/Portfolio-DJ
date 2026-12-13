import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { gaPageView, setGaConsent, shouldAskGaConsent } from '../utils/analytics'

// Asks once whether Google Analytics may run. Both buttons look the same on purpose, and nothing
// is sent to Google until "Allow" is pressed.
export default function ConsentBanner() {
  const [open, setOpen] = useState(shouldAskGaConsent)
  const { pathname } = useLocation()

  if (!open) return null

  const choose = (granted) => {
    setGaConsent(granted)
    if (granted) gaPageView(pathname)
    setOpen(false)
  }

  const btn =
    'rounded-lg border border-panel-edge px-4 py-2 text-sm font-semibold text-white transition-colors hover:border-neon-blue/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-neon-blue'

  return (
    <section
      aria-label="Analytics consent"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-panel-edge bg-panel px-4 py-4 shadow-2xl sm:px-6"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-relaxed text-[#C9CEEA]">
          May I use Google Analytics to see which pages are useful? It sets cookies and sends visit data to Google. The
          site works the same either way.{' '}
          <Link to="/privacy" className="text-neon-blue hover:underline">
            Privacy notice
          </Link>
        </p>
        <div className="flex shrink-0 gap-3">
          <button type="button" className={btn} onClick={() => choose(false)}>
            Decline
          </button>
          <button type="button" className={btn} onClick={() => choose(true)}>
            Allow
          </button>
        </div>
      </div>
    </section>
  )
}
