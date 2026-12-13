import { useMemo, useState } from 'react'
import { useProfile } from '@/app/useProfile'
import { DayNav } from '@/components/DayNav'
import { MiniHearts } from '@/components/MiniHearts'
import { RING_COLORS } from '@/components/TripleHeart'
import { addMonths, computeRings, countMet, MAX_MONTHS_BACK, monthCells, monthDates, monthOf, monthRange, periodDays, weekdayLabels, type DayRings } from '@/lib/calendar'
import { formatDay, parseISO, todayISO } from '@/lib/dates'
import type { ShareMetric } from '@/lib/partner'
import { ovulationForRange, predictedDays, predictPeriod } from '@/lib/periodPrediction'
import { useCalendarMonth } from '@/features/calendar/api'
import { DaySheet } from '@/features/calendar/DaySheet'
import { usePartner, usePartnerRealtime, usePartnerSharing } from '@/features/partner/api'
import { useGoalsOf, usePeriods, useUserId } from '@/features/tracking/api'

const POLL_MS = 60_000
const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' })
const pct = (v: number) => `${Math.round(v * 100)} percent`

interface CellProps {
  date: string
  today: string
  rings: DayRings | undefined
  can: (m: ShareMetric) => boolean
  isPeriod: boolean
  isPredicted: boolean
  ovulation: 'logged' | 'estimated' | null
  onSelect: (date: string) => void
}

function DayCell({ date, today, rings, can, isPeriod, isPredicted, ovulation, onSelect }: CellProps) {
  const future = date > today
  const isToday = date === today
  const r = rings ?? { water: 0, steps: 0, weight: 0 }

  let label = formatDay(date)
  if (future) {
    label += '. Upcoming.'
  } else {
    const bits: string[] = []
    if (can('steps')) bits.push(`steps ${pct(r.steps)}`)
    if (can('water')) bits.push(`water ${pct(r.water)}`)
    if (can('weight')) bits.push(`weight ${pct(r.weight)}`)
    label += `. ${bits.join(', ')}.`
    if (isPeriod) label += ' Period day.'
  }
  if (isPredicted && !isPeriod) label += ' Period expected, an estimate.'
  if (ovulation === 'logged') label += ' Ovulation logged.'
  else if (ovulation === 'estimated') label += ' Ovulation expected, an estimate.'

  const bgClass = isPeriod
    ? 'bg-heart-soft'
    : ovulation === 'logged'
      ? 'bg-emerald-500/20'
      : 'bg-chalk'

  const outlineClass =
    isPredicted && !isPeriod
      ? 'outline-dashed outline-2 -outline-offset-2 outline-heart-deep'
      : ovulation === 'estimated' && !isPeriod
        ? 'outline-dashed outline-2 -outline-offset-2 outline-emerald-500'
        : ''

  const hasForecastMarker = (isPredicted && !isPeriod) || ovulation !== null

  return (
    <button
      type="button"
      disabled={future}
      onClick={() => onSelect(date)}
      aria-label={label}
      aria-current={isToday ? 'date' : undefined}
      className={`relative flex w-full flex-col items-center rounded-xl pb-1 pt-0.5 transition ${bgClass} ${outlineClass} ${isToday ? 'ring-2 ring-ink' : ''} ${
        future ? (hasForecastMarker ? 'opacity-80' : 'opacity-35') : 'active:scale-95'
      }`}
    >
      <span className="text-[11px] font-semibold leading-4 text-ink-soft">{Number(date.slice(8))}</span>
      {future ? (
        <span className="block h-[31px]" />
      ) : (
        <MiniHearts steps={can('steps') ? r.steps : 0} water={can('water') ? r.water : 0} weight={can('weight') ? r.weight : 0} size={34} />
      )}
      {isPeriod && <span aria-hidden="true" className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-heart-deep" />}
      {!isPeriod && ovulation && (
        <span
          aria-hidden="true"
          className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${
            ovulation === 'logged' ? 'bg-emerald-500' : 'border border-emerald-500 bg-transparent'
          }`}
        />
      )}
    </button>
  )
}

export default function Calendar() {
  const uid = useUserId()
  const { data: profile } = useProfile()
  const partner = usePartner()
  const today = todayISO()
  const thisMonth = monthOf(today)

  const [month, setMonth] = useState(thisMonth)
  const [who, setWho] = useState<'me' | 'partner'>('me')
  const [selected, setSelected] = useState(today)
  const [open, setOpen] = useState(false)

  const p = partner.data ?? null
  const viewingPartner = who === 'partner' && p !== null
  const personId = viewingPartner && p ? p.id : uid
  const poll = viewingPartner ? POLL_MS : undefined

  const sharing = usePartnerSharing(viewingPartner ? personId : '')
  usePartnerRealtime(viewingPartner ? personId : '')

  const can = (m: ShareMetric) => !viewingPartner || Boolean(sharing.data?.[m])
  const tracksPeriods = viewingPartner ? Boolean(p?.tracksPeriods) : Boolean(profile?.tracks_periods)
  const withPeriods = tracksPeriods && can('periods')

  const goals = useGoalsOf(personId, poll)
  const cal = useCalendarMonth(personId, month, withPeriods, poll)

  const { first, last } = monthRange(month)
  const dates = useMemo(() => monthDates(month), [month])
  const cells = useMemo(() => monthCells(month), [month])

  const rings = useMemo(() => {
    if (!cal.data || !goals.data) return null
    return computeRings(dates, new Map(cal.data.days.map((d) => [d.date, d])), cal.data.baseWeight, goals.data)
  }, [dates, cal.data, goals.data])

  const periodSet = useMemo(
    () => (withPeriods && cal.data ? periodDays(cal.data.periods, first, last, today) : new Set<string>()),
    [withPeriods, cal.data, first, last, today],
  )

  const ownPeriods = usePeriods(!viewingPartner && Boolean(profile?.tracks_periods))

  const predictedSet = useMemo(() => {
    if (viewingPartner || !profile?.tracks_periods || !profile.period_predictions || !ownPeriods.data) return new Set<string>()
    const pred = predictPeriod(ownPeriods.data.map((r) => r.start_date))
    return pred ? predictedDays(pred, first, last, today) : new Set<string>()
  }, [viewingPartner, profile?.tracks_periods, profile?.period_predictions, ownPeriods.data, first, last, today])

  const ovulation = useMemo(() => {
    if (viewingPartner || !profile?.tracks_periods || !ownPeriods.data) {
      return { logged: new Set<string>(), estimated: new Set<string>(), next: null }
    }
    return ovulationForRange(ownPeriods.data, first, last, today)
  }, [viewingPartner, profile?.tracks_periods, ownPeriods.data, first, last, today])

  const failed = cal.isError || goals.isError || (viewingPartner && sharing.isError)
  const ready = Boolean(rings) && (!viewingPartner || Boolean(sharing.data))
  const name = p?.name ?? 'your partner'
  const maxMonth = !viewingPartner && profile?.tracks_periods ? addMonths(thisMonth, 2) : thisMonth

  const hidden: string[] = []
  if (viewingPartner && sharing.data) {
    if (!sharing.data.steps) hidden.push('steps')
    if (!sharing.data.water) hidden.push('water')
    if (!sharing.data.weight) hidden.push('weight')
    if (p?.tracksPeriods && !sharing.data.periods) hidden.push('periods')
  }

  const waterDays = rings && can('water') ? countMet(rings, 'water', today) : null
  const stepDays = rings && can('steps') ? countMet(rings, 'steps', today) : null
  const periodCount = [...periodSet].filter((d) => d <= today).length

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Calendar</h1>
        {p && (
          <div role="group" aria-label="Whose calendar" className="flex gap-2">
            <button
              type="button"
              className="chip"
              aria-pressed={!viewingPartner}
              onClick={() => setWho('me')}
            >
              You
            </button>
            <button
              type="button"
              className="chip max-w-[8rem] truncate"
              aria-pressed={viewingPartner}
              onClick={() => {
                setWho('partner')
                if (month > thisMonth) setMonth(thisMonth)
              }}
            >
              {p.name ?? 'Partner'}
            </button>
          </div>
        )}
      </header>

      <DayNav
        unit="month"
        label={monthFmt.format(parseISO(first))}
        canBack={month > addMonths(thisMonth, -MAX_MONTHS_BACK)}
        canForward={month < maxMonth}
        onBack={() => setMonth((m) => addMonths(m, -1))}
        onForward={() => setMonth((m) => addMonths(m, 1))}
      />
      {month !== thisMonth && (
        <button type="button" className="link-action -mt-2 block w-full text-center" onClick={() => setMonth(thisMonth)}>
          Back to this month
        </button>
      )}

      {failed && (
        <div className="card text-center" role="alert">
          <h2 className="text-xl font-bold">Couldn't load this month</h2>
          <p className="mt-1 text-ink-soft">Check your connection, then try again.</p>
          <button
            type="button"
            className="btn-ink mt-4"
            onClick={() => {
              void cal.refetch()
              void goals.refetch()
              void sharing.refetch()
            }}
          >
            Try again
          </button>
        </div>
      )}

      {!ready && !failed && <div role="status" aria-busy="true" aria-label="Loading the calendar" className="h-80 animate-pulse rounded-3xl bg-ink/5" />}

      {ready && (
        <>
          <section className="card !p-3" aria-label={`${monthFmt.format(parseISO(first))}, ${viewingPartner ? name : 'you'}`}>
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-ink-mute" aria-hidden="true">
              {weekdayLabels().map((d, i) => (
                <span key={i}>{d.short}</span>
              ))}
            </div>
            <ol className="mt-1 grid grid-cols-7 gap-1">
              {cells.map((date, i) =>
                date === null ? (
                  <li key={`pad-${i}`} aria-hidden="true" />
                ) : (
                  <li key={date}>
                    <DayCell
                      date={date}
                      today={today}
                      rings={rings?.get(date)}
                      can={can}
                      isPeriod={periodSet.has(date)}
                      isPredicted={predictedSet.has(date)}
                      ovulation={ovulation.logged.has(date) ? 'logged' : ovulation.estimated.has(date) ? 'estimated' : null}
                      onSelect={(d) => {
                        setSelected(d)
                        setOpen(true)
                      }}
                    />
                  </li>
                ),
              )}
            </ol>
          </section>

          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-xs text-ink-soft" aria-label="Legend">
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: RING_COLORS.steps }} aria-hidden="true" />
              Steps
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: RING_COLORS.water }} aria-hidden="true" />
              Water
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: RING_COLORS.weight }} aria-hidden="true" />
              Weight
            </li>
            {withPeriods && (
              <li className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-heart-soft ring-1 ring-heart-deep" aria-hidden="true" />
                Period
              </li>
            )}
            {predictedSet.size > 0 && (
              <li className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded outline-dashed outline-2 -outline-offset-2 outline-heart-deep" aria-hidden="true" />
                Period (est.)
              </li>
            )}
            {ovulation.logged.size > 0 && (
              <li className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-emerald-500/20 ring-1 ring-emerald-500" aria-hidden="true" />
                Ovulation
              </li>
            )}
            {ovulation.estimated.size > 0 && (
              <li className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded outline-dashed outline-2 -outline-offset-2 outline-emerald-500" aria-hidden="true" />
                Ovulation (est.)
              </li>
            )}
          </ul>

          {(waterDays !== null || stepDays !== null || (withPeriods && periodCount > 0)) && (
            <section className="card" aria-labelledby="month-summary">
              <h2 id="month-summary" className="text-xl font-bold">
                {viewingPartner ? `${name}'s month` : 'Your month'}
              </h2>
              <ul className="mt-2 space-y-1 text-sm text-ink-soft">
                {waterDays !== null && <li>Water goal reached on {waterDays} {waterDays === 1 ? 'day' : 'days'}</li>}
                {stepDays !== null && <li>Steps goal reached on {stepDays} {stepDays === 1 ? 'day' : 'days'}</li>}
                {withPeriods && periodCount > 0 && <li>{periodCount} period {periodCount === 1 ? 'day' : 'days'}</li>}
              </ul>
            </section>
          )}

          {hidden.length > 0 && (
            <p className="px-1 text-sm text-ink-mute">
              {name} doesn't share {hidden.join(', ').replace(/, ([^,]*)$/, ' or $1')}, so those stay empty here.
            </p>
          )}

          <p className="px-1 text-center text-sm text-ink-mute">Tap a day to see you and {p ? name : 'your partner'} side by side.</p>
        </>
      )}

      <DaySheet open={open} onClose={() => setOpen(false)} date={selected} tracksPeriods={Boolean(profile?.tracks_periods)} partner={p} />
    </div>
  )
}