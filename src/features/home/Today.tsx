import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useProfile } from '@/app/useProfile'
import { DayNav } from '@/components/DayNav'
import { Sheet } from '@/components/Sheet'
import { useToast } from '@/components/Toast'
import { TripleHeart } from '@/components/TripleHeart'
import { heartBurst } from '@/lib/confetti'
import { addDaysISO, dayLabel, todayISO } from '@/lib/dates'
import { MAX_BACKFILL_DAYS } from '@/lib/metrics'
import { describePrediction, predictPeriod } from '@/lib/periodPrediction'
import { ratio, streak, weightRatio } from '@/lib/progress'
import { useUnreadCount } from '@/features/notifications/api'
import { usePartner } from '@/features/partner/api'
import { useActions, useDay, useGoals, useHistory, useLatestWeight, usePeriods } from '@/features/tracking/api'
import { MealsCard } from '@/features/tracking/MealsCard'
import { MoodCard } from '@/features/tracking/MoodCard'
import { MoreMetricsCard } from '@/features/tracking/MoreMetricsCard'
import { PeriodCard } from '@/features/tracking/PeriodCard'
import { StepsCard, WeightCard } from '@/features/tracking/StepsWeightCards'
import { WaterCard } from '@/features/tracking/WaterCard'

type RingKey = 'water' | 'steps' | 'weight'
const RING_NAME: Record<RingKey, string> = { water: 'Water', steps: 'Steps', weight: 'Weight' }
const HISTORY_DAYS = 60
const WHATS_NEW_KEY = 'numpy_whats_new_cycle_v1'

function greeting(): string {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function Today() {
  const { data: profile } = useProfile()
  const toast = useToast()
  const [offset, setOffset] = useState(0) // days back from today
  const [whatsNewOpen, setWhatsNewOpen] = useState(false)
  const [openPastSignal, setOpenPastSignal] = useState(0)
  const today = todayISO()
  const date = addDaysISO(today, -offset)

  const goals = useGoals()
  const day = useDay(date)
  const latest = useLatestWeight(date)
  const periods = usePeriods(Boolean(profile?.tracks_periods))
  const history = useHistory(HISTORY_DAYS)
  const partner = usePartner()
  const unread = useUnreadCount().data ?? 0
  const actions = useActions(date)

  useEffect(() => {
    if (!profile?.tracks_periods) return
    try {
      if (!localStorage.getItem(WHATS_NEW_KEY)) {
        const t = window.setTimeout(() => setWhatsNewOpen(true), 600)
        return () => window.clearTimeout(t)
      }
    } catch {
      // Ignore storage access issues
    }
  }, [profile?.tracks_periods])

  function dismissWhatsNew(openPast = false) {
    setWhatsNewOpen(false)
    try {
      localStorage.setItem(WHATS_NEW_KEY, '1')
    } catch {
      // Ignore storage access issues
    }
    if (openPast) setOpenPastSignal((n) => n + 1)
  }

  const periodHint = useMemo(() => {
    if (!profile?.period_predictions || !periods.data) return null
    const p = predictPeriod(periods.data.map((r) => r.start_date))
    return p ? describePrediction(p, today) : null
  }, [profile?.period_predictions, periods.data, today])

  const g = goals.data
  const d = day.data
  const ready = Boolean(g && d && !latest.isLoading)

  const rings =
    ready && g && d
      ? {
          water: ratio(d.waterMl, g.water),
          steps: ratio(d.steps, g.steps),
          weight: weightRatio(latest.data?.weight_kg ?? null, g.weight),
        }
      : null

  // Burst when a ring becomes full because of something the person just did. Loading a day that is
  // already complete, or switching days, never triggers it.
  const prev = useRef<{ date: string; done: Record<RingKey, boolean> } | null>(null)
  useEffect(() => {
    if (!rings) return
    const done: Record<RingKey, boolean> = { water: rings.water >= 1, steps: rings.steps >= 1, weight: rings.weight >= 1 }
    const before = prev.current
    if (before && before.date === date) {
      const fresh = (Object.keys(done) as RingKey[]).filter((k) => done[k] && !before.done[k])
      if (fresh.length > 0) {
        heartBurst()
        toast.show(done.water && done.steps && done.weight ? 'All three rings full. Perfect day.' : `${RING_NAME[fresh[0]]} goal done.`)
      }
    }
    prev.current = { date, done }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rings?.water, rings?.steps, rings?.weight, date])

  const streaks = useMemo(() => {
    const days = history.data?.days
    if (!g || !days) return { water: 0, steps: 0 }
    const water = new Set<string>(days.filter((x) => g.water && x.water_ml >= g.water).map((x) => x.date))
    const steps = new Set<string>(days.filter((x) => g.steps && x.steps !== null && x.steps >= g.steps).map((x) => x.date))
    return { water: streak(water, today), steps: streak(steps, today) }
  }, [g, history.data, today])

  const streakText = (n: number) => (n >= HISTORY_DAYS ? `${HISTORY_DAYS}+` : String(n))
  const name = profile?.name ?? 'there'

  return (
    <div className="space-y-4">
      <DayNav
        label={dayLabel(date, today)}
        canBack={offset < MAX_BACKFILL_DAYS}
        canForward={offset > 0}
        onBack={() => setOffset((o) => o + 1)}
        onForward={() => setOffset((o) => Math.max(0, o - 1))}
      />

      {(goals.isError || day.isError || latest.isError) && (
        <div className="card text-center" role="alert">
          <h2 className="text-xl font-bold">Couldn't load your day</h2>
          <p className="mt-1 text-ink-soft">Check your connection, then try again.</p>
          <button
            type="button"
            className="btn-ink mt-4"
            onClick={() => {
              void goals.refetch()
              void day.refetch()
              void latest.refetch()
            }}
          >
            Try again
          </button>
        </div>
      )}

      {!ready && !(goals.isError || day.isError || latest.isError) && (
        <div role="status" aria-busy="true" aria-label="Loading your day" className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-3xl bg-ink/5" />
          ))}
        </div>
      )}

      {ready && g && d && rings && (
        <>
          <section className="rounded-blob bg-night p-5 text-white" aria-label="Progress for the day">
            <div className="flex items-start justify-between gap-3">
              <h1 className="font-display text-2xl font-extrabold">
                {offset === 0 ? `${greeting()}, ${name}` : `Logging ${dayLabel(date, today)}`}
              </h1>
              <Link
                to="/app/notifications"
                className="relative -mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white/10"
                aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
              >
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15L6 17zM10 21h4" />
                </svg>
                {unread > 0 && <span aria-hidden="true" className="absolute right-2 top-2 h-3 w-3 rounded-full bg-heart-deep ring-2 ring-ink" />}
              </Link>
            </div>
            <div className="flex justify-center py-3">
              <TripleHeart steps={rings.steps} water={rings.water} weight={rings.weight} size={230} className="text-white" />
            </div>
            <dl className="grid grid-cols-3 gap-2 text-center text-xs text-white/80">
              <div>
                <dt className="font-semibold text-marigold">Steps</dt>
                <dd className="mt-0.5">{Math.round(rings.steps * 100)}%</dd>
              </div>
              <div>
                <dt className="font-semibold text-sea">Water</dt>
                <dd className="mt-0.5">{Math.round(rings.water * 100)}%</dd>
              </div>
              <div>
                <dt className="font-semibold text-[#B7A2FF]">Weight</dt>
                <dd className="mt-0.5">{Math.round(rings.weight * 100)}%</dd>
              </div>
            </dl>
            {offset === 0 && (streaks.water >= 2 || streaks.steps >= 2) && (
              <p className="mt-4 text-center text-sm text-white/80">
                {streaks.water >= 2 && <span>{streakText(streaks.water)}-day water streak</span>}
                {streaks.water >= 2 && streaks.steps >= 2 && <span> · </span>}
                {streaks.steps >= 2 && <span>{streakText(streaks.steps)}-day steps streak</span>}
              </p>
            )}
          </section>

          {g.water ? <WaterCard ml={d.waterMl} entries={d.waterEntries} goal={g.water} actions={actions} /> : null}
          {g.steps ? <StepsCard steps={d.steps} goal={g.steps} actions={actions} /> : null}
          <WeightCard latest={latest.data ?? null} dayWeight={d.weightKg} goal={g.weight} date={date} actions={actions} />
          <MealsCard food={d.food} actions={actions} />
          <MoodCard mood={d.mood} actions={actions} />
          {profile?.tracks_periods && periods.data && (
            <PeriodCard periods={periods.data} actions={actions} prediction={periodHint} openPastSignal={openPastSignal} />
          )}
          <MoreMetricsCard wellness={d.wellness} actions={actions} />
          {partner.data === null && (
            <section className="card" aria-labelledby="nudge-heading">
              <h2 id="nudge-heading" className="text-xl font-bold">
                Better together
              </h2>
              <p className="mt-1 text-sm text-ink-soft">Link your partner to see each other's days and cheer each other on.</p>
              <Link to="/app/partner" className="btn-quiet mt-4 w-full !min-h-[48px]">
                Link your partner
              </Link>
            </section>
          )}
        </>
      )}

      <Sheet open={whatsNewOpen} onClose={() => dismissWhatsNew(false)} title="New: Past periods & ovulation ✨">
        <div className="space-y-3 text-sm text-ink-soft">
          <p>Make your cycle predictions smarter from day one:</p>
          <ul className="space-y-2 rounded-2xl bg-chalk/70 p-3.5 text-ink">
            <li>• <strong>Log past periods</strong> up to 12 months back in one go.</li>
            <li>• <strong>Ovulation tracking</strong> — enter your date or let NumPy auto-estimate it from your cycles.</li>
            <li>• <strong>Color-coded calendar</strong> for logged periods, predictions &amp; ovulation days.</li>
          </ul>
          <div className="grid gap-2 pt-2">
            <button type="button" className="btn-primary w-full" onClick={() => dismissWhatsNew(true)}>
              Log past periods now
            </button>
            <button type="button" className="btn-quiet w-full" onClick={() => dismissWhatsNew(false)}>
              Maybe later
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  )
}