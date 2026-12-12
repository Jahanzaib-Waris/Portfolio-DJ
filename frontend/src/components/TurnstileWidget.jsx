import { useEffect, useRef } from 'react'
import { turnstileSiteKey } from '../utils/turnstile'

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

let scriptPromise
const loadScript = () =>
  (scriptPromise ??= new Promise((resolve, reject) => {
    const el = document.createElement('script')
    el.src = SCRIPT
    el.async = true
    el.onload = () => resolve(window.turnstile)
    el.onerror = () => {
      scriptPromise = undefined
      reject(new Error('Could not load the spam check.'))
    }
    document.head.appendChild(el)
  }))

/** Cloudflare Turnstile check. Loads Cloudflare's script only when a form that needs it is shown. */
export default function TurnstileWidget({ onToken, resetKey }) {
  const box = useRef(null)
  const widget = useRef(null)

  useEffect(() => {
    if (!turnstileSiteKey) return undefined
    let cancelled = false
    loadScript()
      .then((turnstile) => {
        if (cancelled || !box.current) return
        widget.current = turnstile.render(box.current, {
          sitekey: turnstileSiteKey,
          theme: 'dark',
          callback: (token) => onToken(token),
          'expired-callback': () => onToken(''),
          'error-callback': () => onToken(''),
        })
      })
      .catch(() => onToken(''))
    return () => {
      cancelled = true
      if (widget.current != null) window.turnstile?.remove(widget.current)
      widget.current = null
    }
  }, [onToken])

  // A used token is single-use: the form changes resetKey after each send attempt.
  useEffect(() => {
    if (widget.current != null) window.turnstile?.reset(widget.current)
  }, [resetKey])

  if (!turnstileSiteKey) return null
  return <div ref={box} className="mb-4" />
}
