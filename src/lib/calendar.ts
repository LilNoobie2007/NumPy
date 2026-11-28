import { addDaysISO, minISO, parseISO } from '@/lib/dates'
import { ratio, weightRatio } from '@/lib/progress'

// Months are written "2026-11". Days are "2026-11-14".

/** First day of the week: 0 is Sunday (the usual in India), 1 is Monday. */
export const WEEK_START = 0
export const MAX_MONTHS_BACK = 24
/** A period lasts at most 15 days (the database enforces it), so an open one is capped there. */
const MAX_PERIOD_DAYS = 15

const pad = (n: number) => String(n).padStart(2, '0')

export const monthOf = (iso: string) => iso.slice(0, 7)

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

export function monthRange(month: string): { first: string; last: string } {
  const [y, m] = month.split('-').map(Number)
  return { first: `${month}-01`, last: `${month}-${pad(new Date(y, m, 0).getDate())}` }
}

/** Every day of the month, in order. */
export function monthDates(month: string): string[] {
  const { last } = monthRange(month)
  return Array.from({ length: Number(last.slice(8)) }, (_, i) => `${month}-${pad(i + 1)}`)
}

/** The cells of a month grid. `null` is an empty slot before the 1st. */
export function monthCells(month: string): (string | null)[] {
  const lead = (parseISO(`${month}-01`).getDay() - WEEK_START + 7) % 7
  return [...Array<null>(lead).fill(null), ...monthDates(month)]
}

const WEEKDAYS = [
  { short: 'S', long: 'Sunday' },
  { short: 'M', long: 'Monday' },
  { short: 'T', long: 'Tuesday' },
  { short: 'W', long: 'Wednesday' },
  { short: 'T', long: 'Thursday' },
  { short: 'F', long: 'Friday' },
  { short: 'S', long: 'Saturday' },
]
export const weekdayLabels = () => [...WEEKDAYS.slice(WEEK_START), ...WEEKDAYS.slice(0, WEEK_START)]

export interface DayLog {
  water_ml: number
  steps: number | null
  weight_kg: number | null
}
export interface RingGoals {
  water?: number
  steps?: number
  weight?: { start: number; target: number }
}
export interface DayRings {
  water: number
  steps: number
  weight: number
}

/**
 * Ring progress (0 to 1) for each day in `dates`, which must be in order.
 * Weight carries forward: a day without a weigh-in shows progress from the latest one before it,
 * the same way the Today screen does. `baseWeight` is the latest weigh-in before the first day.
 */
export function computeRings(dates: readonly string[], logs: ReadonlyMap<string, DayLog>, baseWeight: number | null, goals: RingGoals): Map<string, DayRings> {
  const out = new Map<string, DayRings>()
  let weight = baseWeight
  for (const date of dates) {
    const log = logs.get(date)
    if (log && log.weight_kg !== null) weight = log.weight_kg
    out.set(date, {
      water: ratio(log?.water_ml ?? 0, goals.water),
      steps: ratio(log?.steps ?? null, goals.steps),
      weight: weightRatio(weight, goals.weight),
    })
  }
  return out
}

export interface PeriodSpan {
  start_date: string
  end_date: string | null
}

/** Every day from `from` to `to` that falls inside a period. A period with no end runs to today, up to 15 days. */
export function periodDays(periods: readonly PeriodSpan[], from: string, to: string, today: string): Set<string> {
  const days = new Set<string>()
  for (const p of periods) {
    const end = p.end_date ?? minISO(today, addDaysISO(p.start_date, MAX_PERIOD_DAYS - 1))
    const stop = end < to ? end : to
    let day = p.start_date < from ? from : p.start_date
    while (day <= stop) {
      days.add(day)
      day = addDaysISO(day, 1)
    }
  }
  return days
}

/** How many days up to and including `today` reached the goal for water or steps. */
export function countMet(rings: ReadonlyMap<string, DayRings>, key: 'water' | 'steps', today: string): number {
  let n = 0
  for (const [date, r] of rings) if (date <= today && r[key] >= 1) n += 1
  return n
}
