import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useProfile } from '@/app/useProfile'
import { DayNav } from '@/components/DayNav'
import { Sheet } from '@/components/Sheet'
import { useToast } from '@/components/Toast'
import { TripleHeart } from '@/components/TripleHeart'
import { heartBurst, partyPopper } from '@/lib/confetti'
import { addDaysISO, dayLabel, todayISO } from '@/lib/dates'
import { hapticCelebrate, hapticSuccess, hapticTap } from '@/lib/haptics'
import { MAX_BACKFILL_DAYS } from '@/lib/metrics'
import { adaptiveGoals, currentCyclePhase, describePrediction, predictPeriod } from '@/lib/periodPrediction'
import { ratio, streak, weightRatio } from '@/lib/progress'
import { useUnreadCount } from '@/features/notifications/api'
import { usePartner } from '@/features/partner/api'
import { useSyncTokenInfo } from '@/features/settings/AppSyncSection'
import { useActions, useDay, useGoals, useHistory, useLatestWeight, usePeriods } from '@/features/tracking/api'
import { MagicLogger } from '@/features/tracking/MagicLogger'
import { MealsCard } from '@/features/tracking/MealsCard'
import { MoodCard } from '@/features/tracking/MoodCard'
import { MoreMetricsCard } from '@/features/tracking/MoreMetricsCard'
import { PeriodCard } from '@/features/tracking/PeriodCard'
import { StepsCard, WeightCard } from '@/features/tracking/StepsWeightCards'
import { useRestDays } from '@/features/tracking/useRestDays'
import { WaterCard } from '@/features/tracking/WaterCard'
import { MicroHabitsStrip } from '@/features/tracking/MicroHabitsStrip'
import { WhatsNewSheet } from '@/components/WhatsNewSheet'

type RingKey = 'water' | 'steps' | 'weight'
const RING_NAME: Record<RingKey, string> = { water: 'Water', steps: 'Steps', weight: 'Weight' }
const HISTORY_DAYS = 60
const WHATS_NEW_KEY = 'numpy_whats_new_cycle_v1'
const BLUR_KEY = 'numpy_privacy_blur'

function greeting(): string {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** Subtle time-of-day radial glow behind the dark TripleHeart hero card. */
function heroGlow(restDay: boolean): string {
  if (restDay) return 'radial-gradient(circle at 50% 30%, rgba(16, 185, 129, 0.22), transparent 68%)'
  const h = new Date().getHours()
  if (h < 12) return 'radial-gradient(circle at 50% 25%, rgba(245, 165, 36, 0.22), transparent 68%)'
  if (h < 17) return 'radial-gradient(circle at 50% 25%, rgba(31, 162, 201, 0.22), transparent 68%)'
  return 'radial-gradient(circle at 50% 25%, rgba(214, 32, 74, 0.22), transparent 68%)'
}

/** Bridges rest days across an existing streak without creating fake streaks from 0. */
function streakWithRest(met: Set<string>, rest: Set<string>, today: string): number {
  if (met.size === 0) return 0
  const earliest = [...met].sort()[0]
  const merged = new Set(met)
  for (const d of rest) {
    if (d >= earliest) merged.add(d)
  }
  return streak(merged, today)
}

export default function Today() {
  const { data: profile } = useProfile()
  const toast = useToast()
  const [offset, setOffset] = useState(0)
  const [whatsNewOpen, setWhatsNewOpen] = useState(false)
  const [openPastSignal, setOpenPastSignal] = useState(0)
  const [privacyBlur, setPrivacyBlur] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(BLUR_KEY) === '1'
    } catch {
      return false
    }
  })

  const today = todayISO()
  const date = addDaysISO(today, -offset)

  const goals = useGoals()
  const day = useDay(date)
  const latest = useLatestWeight(date)
  const periods = usePeriods(Boolean(profile?.tracks_periods))
  const history = useHistory(HISTORY_DAYS)
  const partner = usePartner()
  const unread = useUnreadCount().data ?? 0
  const syncInfo = useSyncTokenInfo()
  const restDays = useRestDays()
  const actions = useActions(date)

  const isRestDay = restDays.dates.has(date)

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

  function toggleBlur() {
    hapticTap()
    setPrivacyBlur((cur) => {
      const next = !cur
      try {
        sessionStorage.setItem(BLUR_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

  const periodHint = useMemo(() => {
    if (!profile?.period_predictions || !periods.data) return null
    const p = predictPeriod(periods.data.map((r) => r.start_date))
    return p ? describePrediction(p, today) : null
  }, [profile?.period_predictions, periods.data, today])

  const cyclePhase = useMemo(
    () => (profile?.tracks_periods && periods.data ? currentCyclePhase(periods.data, date) : null),
    [profile?.tracks_periods, periods.data, date],
  )

  const g = goals.data
  const d = day.data
  const ready = Boolean(g && d && !latest.isLoading)

  const effective = useMemo(
    () =>
      adaptiveGoals(
        { water: g?.water, steps: g?.steps },
        cyclePhase,
        Boolean(profile?.tracks_periods) && profile?.adaptive_cycle_goals !== false,
      ),
    [g?.water, g?.steps, cyclePhase, profile?.tracks_periods, profile?.adaptive_cycle_goals],
  )

  const rings =
    ready && g && d
      ? {
          water: ratio(d.waterMl, effective.water),
          steps: ratio(d.steps, effective.steps),
          weight: weightRatio(latest.data?.weight_kg ?? null, g.weight),
        }
      : null

  // Celebrate when a ring fills from an action just taken
  const prev = useRef<{ date: string; done: Record<RingKey, boolean> } | null>(null)
  useEffect(() => {
    if (!rings) return
    const done: Record<RingKey, boolean> = { water: rings.water >= 1, steps: rings.steps >= 1, weight: rings.weight >= 1 }
    const before = prev.current
    if (before && before.date === date) {
      const fresh = (Object.keys(done) as RingKey[]).filter((k) => done[k] && !before.done[k])
      if (fresh.length > 0) {
        if (done.water && done.steps && done.weight) {
          partyPopper()
          hapticCelebrate()
          toast.show('All three rings full. Perfect day!')
        } else {
          heartBurst()
          hapticSuccess()
          toast.show(`${RING_NAME[fresh[0]]} goal done!`)
        }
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
    return {
      water: streakWithRest(water, restDays.dates, today),
      steps: streakWithRest(steps, restDays.dates, today),
    }
  }, [g, history.data, restDays.dates, today])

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
          <section
            className="rounded-blob bg-night p-5 text-white transition-[background-image] duration-500"
            style={{ backgroundImage: heroGlow(isRestDay) }}
            aria-label="Progress for the day"
          >
            <div className="flex items-start justify-between gap-2">
              <h1 className="font-display text-2xl font-extrabold">
                {offset === 0 ? `${greeting()}, ${name}` : `Logging ${dayLabel(date, today)}`}
              </h1>
              <div className="-mr-2 -mt-1 flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={toggleBlur}
                  aria-pressed={privacyBlur}
                  aria-label={privacyBlur ? 'Show hidden numbers' : 'Blur private numbers'}
                  title={privacyBlur ? 'Show numbers' : 'Privacy blur'}
                  className={`grid h-10 w-10 place-items-center rounded-full transition ${
                    privacyBlur ? 'bg-white/20 text-white' : 'text-white/75 hover:bg-white/10'
                  }`}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {privacyBlur ? (
                      <>
                        <path d="M17.94 17.94A10.1 10.1 0 0 1 12 20c-6.5 0-10-8-10-8a18.5 18.5 0 0 1 5.06-5.94" />
                        <path d="M9.9 4.24A9.1 9.1 0 0 1 12 4c6.5 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19" />
                        <path d="M2 2l20 20" />
                      </>
                    ) : (
                      <>
                        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                        <circle cx="12" cy="12" r="3" />
                      </>
                    )}
                  </svg>
                </button>
                <Link
                  to="/app/notifications"
                  className="relative grid h-10 w-10 place-items-center rounded-full hover:bg-white/10"
                  aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
                >
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15L6 17zM10 21h4" />
                  </svg>
                  {unread > 0 && <span aria-hidden="true" className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-heart-deep ring-2 ring-ink" />}
                </Link>
              </div>
            </div>

            <div className="flex justify-center py-3">
              <TripleHeart steps={rings.steps} water={rings.water} weight={rings.weight} size={226} className="text-white" />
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
                <dd className={`mt-0.5 ${privacyBlur ? 'blur-sm select-none' : ''}`}>{Math.round(rings.weight * 100)}%</dd>
              </div>
            </dl>

            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
              {offset === 0 && (streaks.water >= 2 || streaks.steps >= 2) && (
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/90">
                  {streaks.water >= 2 && `${streakText(streaks.water)}d water`}
                  {streaks.water >= 2 && streaks.steps >= 2 && ' · '}
                  {streaks.steps >= 2 && `${streakText(streaks.steps)}d steps`}
                  {isRestDay && ' · 🛡️'}
                </span>
              )}
              {effective.adapted && (
                <span className="rounded-full bg-heart-deep/25 px-3 py-1 text-xs font-semibold text-rose-200 ring-1 ring-heart-deep/40">
                  Recovery targets
                </span>
              )}
              <button
                type="button"
                disabled={restDays.toggling}
                onClick={() => void restDays.toggle(date)}
                aria-pressed={isRestDay}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition active:scale-95 ${
                  isRestDay ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40' : 'bg-white/10 text-white/75 hover:bg-white/15'
                }`}
              >
                {isRestDay ? '🛡️ Rest day on' : 'Take rest day'}
              </button>
            </div>
          </section>

          {offset === 0 && syncInfo.data?.last_synced_at && syncInfo.data.last_summary && (
            <Link
              to="/app/settings?section=sync"
              className="flex items-center justify-between gap-2 rounded-2xl border border-ink/10 bg-surface px-3.5 py-2 text-xs text-ink-soft transition hover:border-ink/25"
            >
              <span className="flex min-w-0 items-center gap-2 truncate">
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                <span className="truncate">Synced · {syncInfo.data.last_summary}</span>
              </span>
              <span className="shrink-0 font-semibold text-ink-mute">Sync ›</span>
            </Link>
          )}

          {/* Hinglish Voice & One-Line Magic Logger */}
          <MagicLogger day={d} actions={actions} />
          <MicroHabitsStrip date={date} />

          {effective.water ? <WaterCard ml={d.waterMl} entries={d.waterEntries} goal={effective.water} actions={actions} isToday={offset === 0} /> : null}
          {effective.steps ? <StepsCard steps={d.steps} goal={effective.steps} actions={actions} restDay={isRestDay} /> : null}
          <WeightCard latest={latest.data ?? null} dayWeight={d.weightKg} goal={g.weight} date={date} actions={actions} blurred={privacyBlur} />
          <MealsCard food={d.food} actions={actions} />
          <MoodCard mood={d.mood} actions={actions} />
          {profile?.tracks_periods && periods.data && (
            <div className={privacyBlur ? 'blur-sm transition' : 'transition'}>
              <PeriodCard
                periods={periods.data}
                actions={actions}
                prediction={periodHint}
                openPastSignal={openPastSignal}
                adaptiveNote={effective.note}
              />
            </div>
          )}
          <MoreMetricsCard wellness={d.wellness} actions={actions} />
          {partner.data === null && (
            <section className="card" aria-labelledby="nudge-heading">
              <h2 id="nudge-heading" className="text-xl font-bold">
                Better together
              </h2>
              <p className="mt-1 text-sm text-ink-soft">Link your partner to share days and cheer each other on.</p>
              <Link to="/app/partner" className="btn-quiet mt-4 w-full !min-h-[48px]">
                Link your partner
              </Link>
            </section>
          )}
        </>
      )}

      <WhatsNewSheet />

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