import { useState } from 'react'
import { DayNav } from '@/components/DayNav'
import { TripleHeart } from '@/components/TripleHeart'
import { addDaysISO, dayLabel, todayISO } from '@/lib/dates'
import { MAX_BACKFILL_DAYS } from '@/lib/metrics'
import { partnerCareCue } from '@/lib/periodPrediction'
import { ratio, weightRatio } from '@/lib/progress'
import { DaySummary } from '@/features/partner/DaySummary'
import { usePartnerRealtime, usePartnerSharing, type Partner } from '@/features/partner/api'
import { useDayOf, useGoalsOf, useLatestWeightOf, usePeriodsOf } from '@/features/tracking/api'

const POLL_MS = 60_000

/** A read-only look at one day of your partner's log. Only what they share is shown. */
export function PartnerDay({ partner }: { partner: Partner }) {
  const [offset, setOffset] = useState(0)
  const today = todayISO()
  const date = addDaysISO(today, -offset)
  const who = partner.name ?? 'Your partner'

  usePartnerRealtime(partner.id)
  const sharing = usePartnerSharing(partner.id)
  const day = useDayOf(partner.id, date, POLL_MS)
  const goals = useGoalsOf(partner.id, POLL_MS)
  const latest = useLatestWeightOf(partner.id, date, POLL_MS)
  const periodsShared = Boolean(sharing.data?.periods) && partner.tracksPeriods
  const periods = usePeriodsOf(partner.id, periodsShared, POLL_MS)

  const s = sharing.data
  const d = day.data
  const g = goals.data
  const failed = sharing.isError || day.isError || goals.isError || latest.isError
  const ready = Boolean(s && d && g && !latest.isLoading)

  const rings =
    ready && s && d && g
      ? {
          water: s.water ? ratio(d.waterMl, g.water) : 0,
          steps: s.steps ? ratio(d.steps, g.steps) : 0,
          weight: s.weight ? weightRatio(latest.data?.weight_kg ?? null, g.weight) : 0,
        }
      : null

  const pct = (shared: boolean | undefined, v: number) => (shared ? `${Math.round(v * 100)}%` : 'Not shared')
  const barWidth = (shared: boolean | undefined, v: number) => `${shared ? Math.min(100, Math.round(v * 100)) : 0}%`
  const careCue = offset === 0 && periodsShared ? partnerCareCue(periods.data, today, who) : null

  return (
    <section aria-label={`${who}'s log`} className="space-y-3">
      <DayNav
        label={dayLabel(date, today)}
        canBack={offset < MAX_BACKFILL_DAYS}
        canForward={offset > 0}
        onBack={() => setOffset((o) => o + 1)}
        onForward={() => setOffset((o) => Math.max(0, o - 1))}
      />

      {failed && (
        <div className="card text-center" role="alert">
          <p className="font-semibold">Couldn't load {who}'s day</p>
          <p className="mt-1 text-sm text-ink-soft">Check your connection, then try again.</p>
          <button
            type="button"
            className="btn-ink mt-3"
            onClick={() => {
              void sharing.refetch()
              void day.refetch()
              void goals.refetch()
              void latest.refetch()
            }}
          >
            Try again
          </button>
        </div>
      )}

      {!ready && !failed && <div role="status" aria-busy="true" aria-label={`Loading ${who}'s day`} className="h-56 animate-pulse rounded-3xl bg-ink/5" />}

      {ready && s && d && g && rings && (
        <>
          {careCue && (
            <div className="rounded-2xl border border-heart-deep/25 bg-heart-soft/70 px-4 py-3 text-sm">
              <p className="font-bold text-heart-dark">{careCue.title}</p>
              <p className="mt-0.5 text-ink-soft">{careCue.body}</p>
            </div>
          )}

          <div className="flex items-center gap-4 rounded-blob bg-night p-4 text-white">
            <div className="shrink-0">
              <TripleHeart steps={rings.steps} water={rings.water} weight={rings.weight} size={116} className="text-white" />
            </div>
            <dl className="min-w-0 flex-1 space-y-2.5 text-xs">
              <div>
                <div className="flex items-center justify-between">
                  <dt className="font-semibold text-marigold">Steps</dt>
                  <dd className="text-white/85">{pct(s.steps, rings.steps)}</dd>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full rounded-full bg-marigold transition-all" style={{ width: barWidth(s.steps, rings.steps) }} />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <dt className="font-semibold text-sea">Water</dt>
                  <dd className="text-white/85">{pct(s.water, rings.water)}</dd>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full rounded-full bg-sea transition-all" style={{ width: barWidth(s.water, rings.water) }} />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <dt className="font-semibold text-[#B7A2FF]">Weight</dt>
                  <dd className="text-white/85">{pct(s.weight, rings.weight)}</dd>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full rounded-full bg-[#B7A2FF] transition-all" style={{ width: barWidth(s.weight, rings.weight) }} />
                </div>
              </div>
            </dl>
          </div>

          <div className="card !p-4">
            <DaySummary date={date} today={today} data={d} goals={g} latest={latest.data ?? null} shared={s} tracksPeriods={partner.tracksPeriods} periods={periods.data} />
          </div>

          <p className="text-center text-xs text-ink-mute">Read only · Updates live as {who} logs.</p>
        </>
      )}
    </section>
  )
}