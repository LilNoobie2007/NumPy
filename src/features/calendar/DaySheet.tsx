import { Sheet } from '@/components/Sheet'
import { TripleHeart } from '@/components/TripleHeart'
import { monthOf } from '@/lib/calendar'
import { formatDay, todayISO } from '@/lib/dates'
import { ratio, weightRatio } from '@/lib/progress'
import { useCalendarMonth } from '@/features/calendar/api'
import { DaySummary } from '@/features/partner/DaySummary'
import { usePartnerSharing, type Partner } from '@/features/partner/api'
import { useDayOf, useGoalsOf, useLatestWeightOf, useUserId } from '@/features/tracking/api'

interface Props {
  open: boolean
  onClose: () => void
  date: string
  tracksPeriods: boolean
  partner: Partner | null | undefined
}

/** One day for you, and for your partner too when you are linked. */
export function DaySheet({ open, onClose, date, tracksPeriods, partner }: Props) {
  const uid = useUserId()
  return (
    <Sheet open={open} onClose={onClose} title={formatDay(date)}>
      <div className="space-y-6">
        <PersonDay label="You" userId={uid} date={date} isPartner={false} tracksPeriods={tracksPeriods} />
        {partner && <PersonDay label={partner.name ?? 'Your partner'} userId={partner.id} date={date} isPartner tracksPeriods={partner.tracksPeriods} />}
      </div>
    </Sheet>
  )
}

interface PersonProps {
  label: string
  userId: string
  date: string
  isPartner: boolean
  tracksPeriods: boolean
}

function PersonDay({ label, userId, date, isPartner, tracksPeriods }: PersonProps) {
  const today = todayISO()
  // For a partner, nothing is shown until we know what they share. Never assume "everything".
  const sharing = usePartnerSharing(isPartner ? userId : '')
  const day = useDayOf(userId, date)
  const goals = useGoalsOf(userId)
  const latest = useLatestWeightOf(userId, date)
  const periodsOn = tracksPeriods && (!isPartner || Boolean(sharing.data?.periods))
  const month = useCalendarMonth(userId, monthOf(date), periodsOn)

  const shared = isPartner ? (sharing.data ?? undefined) : null
  const failed = day.isError || goals.isError || latest.isError || (isPartner && sharing.isError)
  const ready = Boolean(day.data && goals.data && !latest.isLoading && shared !== undefined)

  if (failed) {
    return (
      <section aria-label={label}>
        <h3 className="text-lg font-bold">{label}</h3>
        <p role="alert" className="mt-1 text-sm text-ink-soft">
          Couldn't load this day. Close and open it again to retry.
        </p>
      </section>
    )
  }
  if (!ready || !day.data || !goals.data || shared === undefined) {
    return <div role="status" aria-busy="true" aria-label={`Loading ${label}`} className="h-48 animate-pulse rounded-3xl bg-ink/5" />
  }

  const d = day.data
  const g = goals.data
  const can = (m: 'water' | 'steps' | 'weight') => shared === null || Boolean(shared[m])
  const rings = {
    water: can('water') ? ratio(d.waterMl, g.water) : 0,
    steps: can('steps') ? ratio(d.steps, g.steps) : 0,
    weight: can('weight') ? weightRatio(latest.data?.weight_kg ?? null, g.weight) : 0,
  }

  return (
    <section aria-labelledby={`person-${userId}`}>
      <div className="flex items-center gap-4">
        <TripleHeart steps={rings.steps} water={rings.water} weight={rings.weight} size={84} thickness={3} className="shrink-0 text-ink" />
        <div>
          <h3 id={`person-${userId}`} className="text-lg font-bold">
            {label}
          </h3>
          <p className="text-sm text-ink-soft">
            Steps {can('steps') ? `${Math.round(rings.steps * 100)}%` : 'not shared'} · water {can('water') ? `${Math.round(rings.water * 100)}%` : 'not shared'} · weight{' '}
            {can('weight') ? `${Math.round(rings.weight * 100)}%` : 'not shared'}
          </p>
        </div>
      </div>
      <div className="mt-2">
        <DaySummary date={date} today={today} data={d} goals={g} latest={latest.data ?? null} shared={shared} tracksPeriods={tracksPeriods} periods={periodsOn ? month.data?.periods : []} />
      </div>
    </section>
  )
}
