import { useEffect, useState } from 'react'

const TOUR_STORAGE_KEY = 'numpy_tour_seen_v1'
export const OPEN_TOUR_EVENT = 'numpy:open-tour'

interface TourStep {
  tab: string
  badge: string
  title: string
  body: string
}

const STEPS: TourStep[] = [
  {
    tab: 'Today',
    badge: '1 of 5 · Daily Hub',
    title: 'Log your day in seconds',
    body: 'Track water, steps, meals, weight, mood, and cycle here. Everything saves offline too and syncs automatically when you are back online.',
  },
  {
    tab: 'Calendar',
    badge: '2 of 5 · History',
    title: 'Tap any date to look back',
    body: 'See your streaks, filled rings, and past entries at a glance—or tap an earlier day if you forgot to log something.',
  },
  {
    tab: 'Partner',
    badge: '3 of 5 · Accountability',
    title: 'Share progress on your terms',
    body: 'Generate an invite code to link with a partner. You stay in complete control of which metrics they can see.',
  },
  {
    tab: 'Trends',
    badge: '4 of 5 · Insights',
    title: 'Spot your weekly rhythm',
    body: 'Clean charts show your 7-day and 30-day consistency across hydration, movement, weight, and mood.',
  },
  {
    tab: 'Settings',
    badge: '5 of 5 · Your Vibe',
    title: 'Tune goals & Hinglish reminders',
    body: 'Adjust daily targets, enable push notifications, and switch between Gentle or Roast reminder styles anytime.',
  },
]

export function triggerAppTour() {
  window.dispatchEvent(new Event(OPEN_TOUR_EVENT))
}

export function AppTour() {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(0)

  useEffect(() => {
    try {
      if (!localStorage.getItem(TOUR_STORAGE_KEY)) {
        const timer = window.setTimeout(() => setOpen(true), 450)
        return () => window.clearTimeout(timer)
      }
    } catch {
      // Ignore storage access errors in private browsing
    }
  }, [])

  useEffect(() => {
    const handleOpen = () => {
      setStep(0)
      setOpen(true)
    }
    window.addEventListener(OPEN_TOUR_EVENT, handleOpen)
    return () => window.removeEventListener(OPEN_TOUR_EVENT, handleOpen)
  }, [])

  const closeTour = () => {
    setOpen(false)
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, '1')
    } catch {
      // Ignore storage errors
    }
  }

  if (!open) return null

  const current = STEPS[step]
  const isLast = step === STEPS.length - 1

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="numpy-tour-title"
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/75 backdrop-blur-xs"
    >
      {/* Tour Card */}
      <div className="mx-auto w-full max-w-md px-4 pb-4">
        <div className="rounded-3xl border border-white/10 bg-[#181a2c] p-5 text-white shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <span className="rounded-full bg-rose-500/15 px-3 py-1 text-xs font-medium text-rose-300">
              {current.badge}
            </span>
            <button
              type="button"
              onClick={closeTour}
              className="text-xs font-medium text-slate-400 transition hover:text-white"
            >
              Skip
            </button>
          </div>

          <h2 id="numpy-tour-title" className="text-lg font-semibold tracking-tight text-white">
            {current.title}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{current.body}</p>

          {/* Progress Dots + Controls */}
          <div className="mt-5 flex items-center justify-between">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {STEPS.map((s, idx) => (
                <span
                  key={s.tab}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === step ? 'w-5 bg-rose-500' : 'w-1.5 bg-white/20'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => s - 1)}
                  className="rounded-xl border border-white/10 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/5"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={() => (isLast ? closeTour() : setStep((s) => s + 1))}
                className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-400"
              >
                {isLast ? "Let's go" : 'Next'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Tab Spotlight Indicator (matches the 5-tab nav bar) */}
      <div className="mx-auto w-full max-w-md px-2 pb-2">
        <div className="relative h-16">
          <div
            style={{ left: `${step * 20}%`, width: '20%' }}
            className="absolute inset-y-0 rounded-2xl border-2 border-rose-400 bg-rose-500/15 shadow-[0_0_24px_rgba(244,63,94,0.45)] transition-all duration-300"
          />
        </div>
      </div>
    </div>
  )
}