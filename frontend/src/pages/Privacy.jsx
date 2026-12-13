import { useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import useDocumentMeta from '../hooks/useDocumentMeta'
import { gaConfigured, getGaConsent, setGaConsent } from '../utils/analytics'
import { isDoNotTrack, isOptedOut, setTrackingOptOut } from '../utils/visitor'

const UPDATED = '13 December 2026'

export default function Privacy() {
  useDocumentMeta({
    title: 'Privacy notice — Jerry Dev Studio',
    description: 'What this website records about visitors, why, how long it is kept, and how to switch it off.',
    canonicalPath: '/privacy',
  })

  const { profile } = useOutletContext() || {}
  const [optedOut, setOptedOut] = useState(isOptedOut)
  const dnt = isDoNotTrack()
  const [gaConsent, setGaState] = useState(getGaConsent)
  const gaOn = gaConsent === 'granted'
  const toggleGa = () => {
    setGaConsent(!gaOn)
    setGaState(!gaOn ? 'granted' : 'denied')
  }
  const trackingOff = optedOut || dnt

  const toggle = () => {
    const next = !optedOut
    setTrackingOptOut(next)
    setOptedOut(next)
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <h1 className="system-heading text-3xl text-white sm:text-4xl">Privacy notice</h1>
      <p className="mt-2 text-sm text-[#A1A7CA]">Last updated {UPDATED}</p>

      <div className="mt-8 space-y-8 text-[15px] leading-relaxed text-[#C9CEEA]">
        <section>
          <h2 className="mb-2 text-xl font-bold text-white">Who this is about</h2>
          <p>
            This website is run by {profile?.name || 'Jerry Dev Studio'} (Jerry Dev Studio), an independent mobile and
            full-stack engineering studio. This page explains what the site records about you, in plain language.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-xl font-bold text-white">What the site records</h2>
          <ul className="list-disc space-y-2 pl-5 marker:text-[#6D5AF6]">
            <li>
              <strong className="text-white">Page views.</strong> Which page you opened, when, and the website you came from.
              Each browser gets a random ID, stored in your browser&rsquo;s local storage, so repeat visits can be counted. The
              ID is not your name or email, and the site uses no advertising tools (the quote form&rsquo;s spam check and the optional analytics below are explained separately).
            </li>
            <li>
              <strong className="text-white">The quote form.</strong> If you send a project enquiry, I keep what you type
              (name, email, project details, budget, timeline). I also keep your browser ID with it, so I can see which pages you
              looked at before contacting me and reply with that context.
            </li>
            <li>
              <strong className="text-white">Spam check.</strong> The quote form uses Cloudflare Turnstile to tell people from
              scripts. Its script loads from Cloudflare only when the form is on screen, and Cloudflare sees your IP address and
              browser details to make that decision, under its own privacy policy. I receive only a pass or fail, and I send
              Cloudflare nothing about you.
            </li>
            {gaConfigured() && (
              <li>
                <strong className="text-white">Google Analytics (only if you allow it).</strong> If you press &ldquo;Allow&rdquo; on the
                banner, the site loads Google Analytics 4. It sets cookies (names starting with _ga) and sends Google the pages you open, the
                website you came from, your approximate location, and your device and browser type, so I can see which pages are useful.
                Google receives your IP address for this, under its own privacy policy, and can process it outside your country. Advertising
                features are switched off. Nothing is sent to Google if you decline, if your browser sends Do Not Track, or if you turn
                tracking off below. Google keeps this data for 2 months.
              </li>
            )}
            <li>
              <strong className="text-white">Links in my emails.</strong> A link in an email I send you can contain a private
              code. If you open it, your browser ID is linked to your contact record, so I can see whether and what you looked at
              on this site afterwards.
            </li>
          </ul>
          <p className="mt-3">
            <strong className="text-white">Interactive prototypes.</strong> The demos under Prototypes run in your browser with made-up data. What you do in
            them (swipes, chat messages, survey answers) is not sent to or stored by this site. The voice demo uses your browser&rsquo;s own speech
            recognition, which some browsers (for example Chrome) send to their provider to turn speech into text; it only starts when you press the
            microphone button.
          </p>
          <p className="mt-3">
            The services that host this site (Firebase Hosting and Supabase) also keep standard technical logs, which can include
            your IP address, under their own policies. This site does not use those logs to identify you.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-xl font-bold text-white">Why</h2>
          <p>
            To reply to enquiries, to follow up on conversations I have started, and to understand which parts of the site are
            useful. I do not sell data or share it for advertising.{gaConfigured() ? ' If you allow Google Analytics, Google processes the visit data it collects.' : ''}
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-xl font-bold text-white">Who else sees it</h2>
          <p>
            Your enquiry is stored with Supabase (database) and a short notification of it is sent to a private Discord channel
            that only I can read. If tracking is on in your browser, the notification also lists the pages you viewed here before
            contacting me. Hosting is on Firebase (Google). Nothing else receives your details, except Google if you allow Google Analytics (see above).
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-xl font-bold text-white">How long it is kept</h2>
          <ul className="list-disc space-y-2 pl-5 marker:text-[#6D5AF6]">
            <li>Page views that are not linked to a contact: up to 90 days.</li>
            <li>Page views linked to a contact: up to 12 months.</li>
            <li>Enquiries and contact records: for as long as they are needed to deal with your enquiry, or until you ask me to delete them.</li>
          </ul>
        </section>

        <section>
          <h2 className="mb-2 text-xl font-bold text-white">Your choices</h2>
          <p>
            You can switch visit tracking off for this browser. It stops page-view recording and linking, and removes the browser ID
            that is stored here. A browser that sends the &ldquo;Do Not Track&rdquo; signal is respected automatically.
          </p>
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-panel-edge bg-panel/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm" role="status">
              {dnt
                ? 'Tracking is off: your browser sends Do Not Track.'
                : optedOut
                  ? 'Tracking is off for this browser.'
                  : 'Tracking is on for this browser.'}
            </p>
            {!dnt && (
              <button
                type="button"
                onClick={toggle}
                aria-pressed={optedOut}
                className="rounded-lg border border-panel-edge px-4 py-2 text-sm font-semibold text-white transition-colors hover:border-neon-blue/60"
              >
                {optedOut ? 'Turn tracking back on' : 'Turn tracking off'}
              </button>
            )}
          </div>
          {gaConfigured() && !dnt && (
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-panel-edge bg-panel/60 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm" role="status">
                {optedOut
                  ? 'Google Analytics is off because tracking is off for this browser.'
                  : gaOn
                    ? 'Google Analytics is allowed in this browser.'
                    : 'Google Analytics is off in this browser.'}
              </p>
              {!optedOut && (
                <button
                  type="button"
                  onClick={toggleGa}
                  aria-pressed={gaOn}
                  className="rounded-lg border border-panel-edge px-4 py-2 text-sm font-semibold text-white transition-colors hover:border-neon-blue/60"
                >
                  {gaOn ? 'Turn Google Analytics off' : 'Allow Google Analytics'}
                </button>
              )}
            </div>
          )}
          {trackingOff && <p className="mt-2 text-sm text-[#A1A7CA]">You can still contact me through the quote form; it will simply not include a browser ID.</p>}
          <p className="mt-4">
            To see, correct or delete what I hold about you, contact me
            {profile?.email ? (
              <>
                {' '}at <a className="text-neon-blue hover:underline" href={`mailto:${profile.email}`}>{profile.email}</a>
              </>
            ) : (
              <> through the quote form on this site</>
            )}
            . If you are in the EU, UK or another region with data-protection law, you also have the right to complain to your local regulator.
          </p>
        </section>

        <p className="text-sm text-[#A1A7CA]">
          <Link to="/" className="text-neon-blue hover:underline">Back to the home page</Link>
        </p>
      </div>
    </div>
  )
}
