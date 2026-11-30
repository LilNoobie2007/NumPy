import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { TripleHeart } from '@/components/TripleHeart'
import { useAuth } from '@/app/AuthProvider'
import { heartBurst } from '@/lib/confetti'
import { useInstall } from '@/lib/install'

// The hero is a small game: tap to fill the three rings, and a full day pops.
const STEPS_PER_TAP = 2000
const WATER_PER_TAP = 500
const MAX = { steps: 4, water: 4, weight: 1 }
const GOAL = { steps: MAX.steps * STEPS_PER_TAP, water: MAX.water * WATER_PER_TAP }

type Counts = { steps: number; water: number; weight: number }
const EMPTY: Counts = { steps: 0, water: 0, weight: 0 }

// A sample week for the "side by side" strip: [steps, water, weight] per day.
const WEEK = [
  { day: 'Mon', you: [1, 1, 1], partner: [0.8, 1, 1], period: false },
  { day: 'Tue', you: [0.6, 0.75, 0], partner: [1, 0.5, 0], period: true },
  { day: 'Wed', you: [1, 1, 1], partner: [0.4, 0.75, 1], period: true },
  { day: 'Thu', you: [0.3, 0.5, 0], partner: [0.9, 1, 0], period: true },
  { day: 'Fri', you: [1, 0.75, 1], partner: [1, 1, 1], period: false },
  { day: 'Sat', you: [0.7, 1, 0], partner: [0.6, 0.5, 0], period: false },
  { day: 'Sun', you: [1, 1, 1], partner: [1, 1, 1], period: false },
] as const

export default function Landing() {
  const { session } = useAuth()
  const { canPrompt, install, standalone, ios } = useInstall()
  const [counts, setCounts] = useState<Counts>(EMPTY)
  const [showHelp, setShowHelp] = useState(false)
  const celebrated = useRef(false)

  const done = counts.steps >= MAX.steps && counts.water >= MAX.water && counts.weight >= MAX.weight
  const touched = counts.steps + counts.water + counts.weight > 0

  useEffect(() => {
    if (done && !celebrated.current) {
      celebrated.current = true
      heartBurst({ x: 0.5, y: 0.45 })
    }
    if (!done) celebrated.current = false
  }, [done])

  const bump = (key: keyof Counts) => setCounts((c) => ({ ...c, [key]: Math.min(MAX[key], c[key] + 1) }))

  async function onInstall() {
    if (canPrompt) {
      await install()
      return
    }
    setShowHelp(true)
  }

  const signedIn = Boolean(session)

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-6xl flex-col px-4 pb-10 pt-4 sm:px-8">
      <header className="flex items-center justify-between py-2">
        <div className="flex items-center gap-2">
          <TripleHeart steps={1} water={1} weight={1} size={30} thickness={3.2} className="text-ink" />
          <span className="font-display text-2xl font-extrabold tracking-tight">NumPy</span>
        </div>
        {!signedIn && (
          <Link to="/login" className="rounded-full px-4 py-2.5 text-sm font-semibold hover:bg-ink/5">
            Sign in
          </Link>
        )}
      </header>

      <main className="flex-1">
        <section className="grid gap-8 py-8 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-14 lg:py-14">
          <div>
            <h1 className="text-balance text-[2.6rem] font-extrabold leading-[1.02] sm:text-6xl">
              Drink the water. Take the steps. Your partner can see.
            </h1>
            <p className="mt-5 max-w-[34ch] text-lg leading-relaxed text-ink-soft">
              NumPy tracks weight, water, steps, meals, mood and periods for two people who want to stay
              healthy together.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              {standalone || signedIn ? (
                <Link to="/app" className="btn-primary">
                  Open NumPy
                </Link>
              ) : (
                <button type="button" className="btn-primary" onClick={() => void onInstall()}>
                  Install NumPy
                </button>
              )}
              {!signedIn && (
                <Link to="/login" className="btn-quiet">
                  Sign in
                </Link>
              )}
            </div>

            <AnimatePresence initial={false}>
              {showHelp && !canPrompt && (
                <motion.p
                  key="help"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-4 max-w-[44ch] overflow-hidden rounded-2xl bg-surface px-4 py-3 text-sm leading-relaxed text-ink-soft"
                >
                  {ios
                    ? 'In Safari, tap the Share button, then "Add to Home Screen". Open NumPy from your home screen to sign in and turn on reminders.'
                    : 'Open your browser menu and choose "Install app" or "Add to Home screen". You can also sign in right here in the browser.'}
                </motion.p>
              )}
            </AnimatePresence>
          </div>

          <div className="rounded-blob bg-night p-5 text-white sm:p-7">
            <div className="flex justify-center py-2">
              <TripleHeart steps={counts.steps / MAX.steps} water={counts.water / MAX.water} weight={counts.weight / MAX.weight} size={250} className="text-white" />
            </div>

            <dl className="mt-2 grid grid-cols-3 gap-2 text-center text-xs text-white/75">
              <div>
                <dt className="font-semibold text-marigold">Steps</dt>
                <dd className="mt-0.5">
                  {(counts.steps * STEPS_PER_TAP).toLocaleString('en-IN')} / {GOAL.steps.toLocaleString('en-IN')}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-sea">Water</dt>
                <dd className="mt-0.5">
                  {(counts.water * WATER_PER_TAP).toLocaleString('en-IN')} / {GOAL.water.toLocaleString('en-IN')} ml
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-[#B7A2FF]">Weight</dt>
                <dd className="mt-0.5">{counts.weight >= MAX.weight ? 'Logged' : 'Not yet'}</dd>
              </div>
            </dl>

            <div className="mt-5 grid grid-cols-3 gap-2">
              <button type="button" className="btn-chip" onClick={() => bump('steps')} disabled={counts.steps >= MAX.steps}>
                Walk
              </button>
              <button type="button" className="btn-chip" onClick={() => bump('water')} disabled={counts.water >= MAX.water}>
                Drink
              </button>
              <button type="button" className="btn-chip" onClick={() => bump('weight')} disabled={counts.weight >= MAX.weight}>
                Weigh in
              </button>
            </div>

            <div className="mt-3 flex min-h-[44px] items-center justify-between gap-3 text-sm" role="status" aria-live="polite">
              <p className="text-white/80">
                {done ? 'All three rings full. A perfect day.' : touched ? 'Keep going.' : 'Tap the buttons to fill the hearts.'}
              </p>
              {touched && (
                <button type="button" className="btn-chip shrink-0" onClick={() => setCounts(EMPTY)}>
                  Start over
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="py-8 lg:py-12" aria-labelledby="week-heading">
          <h2 id="week-heading" className="text-3xl font-extrabold sm:text-4xl">
            Your week, side by side
          </h2>
          <p className="mt-3 max-w-[52ch] text-ink-soft">
            Each heart is one day. Steps are the outer ring, water the middle, weight the inside. A red dot
            marks a period day, shown only if its owner chooses to share.
          </p>

          <div className="mt-6 space-y-5 rounded-3xl bg-surface p-4 sm:p-6">
            {(['you', 'partner'] as const).map((who) => (
              <div key={who}>
                <p className="mb-2 text-sm font-semibold">{who === 'you' ? 'You' : 'Your partner'}</p>
                <ol className="grid grid-cols-7 gap-1">
                  {WEEK.map((d) => (
                    <li key={d.day} className="flex flex-col items-center gap-1">
                      <TripleHeart steps={d[who][0]} water={d[who][1]} weight={d[who][2]} size={40} thickness={2.2} className="text-ink" />
                      <span className="text-xs text-ink-mute">{d.day}</span>
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${who === 'partner' && d.period ? 'bg-heart-deep' : 'bg-transparent'}`}
                        aria-hidden="true"
                      />
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="mt-4 border-t border-ink/10 pt-6 text-sm text-ink-mute">
        <p>
          Only you and your linked partner can open your logs inside NumPy. You can export or delete your data
          any time.
        </p>
        <p className="mt-3 text-xs">
          © {new Date().getFullYear()} Kevin Makwana · NumPy. All rights reserved.
        </p>
      </footer>
    </div>
  )
}