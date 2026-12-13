import { addDaysISO, daysBetween, formatShort } from '@/lib/dates'

// Predicts next periods and ovulation from logged cycles on-device.
// Plain statistics, no external calls. Estimate only, not medical advice.

export const MIN_CYCLE = 18
export const MAX_CYCLE = 60
const DEFAULT_CYCLE = 28
const LUTEAL_DAYS = 14
const MAX_USED = 6
const DECAY = 0.8
const MAX_SPREAD = 5
export const FORECAST_CYCLES = 3

export interface CycleInput {
  start_date: string
  end_date: string | null
  ovulation_date?: string | null
}

export interface Prediction {
  lastStart: string
  /** average days from one period start to the next */
  cycleLength: number
  /** margin of error in days, either side */
  spread: number
  /** how many cycles it is based on */
  cycles: number
}

export interface Window {
  expected: string
  start: string
  end: string
}

export interface CycleStats {
  avgCycle: number | null
  avgPeriod: number | null
  loggedCount: number
}

export interface OvulationMap {
  logged: Set<string>
  estimated: Set<string>
  next: { date: string; estimated: boolean } | null
}

/** Days between consecutive starts, oldest first, with implausible gaps dropped. */
export function cycleLengths(starts: readonly string[]): number[] {
  const sorted = [...new Set(starts)].sort()
  const out: number[] = []
  for (let i = 1; i < sorted.length; i++) {
    const gap = daysBetween(sorted[i - 1], sorted[i])
    if (gap >= MIN_CYCLE && gap <= MAX_CYCLE) out.push(gap)
  }
  return out
}

/** Average cycle length and average bleed duration from logged periods. */
export function cycleStats(periods: readonly CycleInput[]): CycleStats {
  const lengths = cycleLengths(periods.map((p) => p.start_date)).slice(-MAX_USED)
  const avgCycle = lengths.length > 0 ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length) : null

  const durations = periods
    .filter((p): p is CycleInput & { end_date: string } => Boolean(p.end_date))
    .map((p) => daysBetween(p.start_date, p.end_date) + 1)
    .filter((d) => d >= 1 && d <= 15)
    .slice(0, MAX_USED)
  const avgPeriod = durations.length > 0 ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null

  return { avgCycle, avgPeriod, loggedCount: periods.length }
}

/** Needs at least 3 logged periods (2 cycles). Returns null until there is enough to go on. */
export function predictPeriod(starts: readonly string[]): Prediction | null {
  const sorted = [...new Set(starts)].sort()
  const lengths = cycleLengths(sorted).slice(-MAX_USED)
  if (lengths.length < 2) return null

  let wSum = 0
  let mean = 0
  lengths.forEach((len, i) => {
    const w = DECAY ** (lengths.length - 1 - i)
    wSum += w
    mean += w * len
  })
  mean /= wSum

  let variance = 0
  lengths.forEach((len, i) => {
    variance += DECAY ** (lengths.length - 1 - i) * (len - mean) ** 2
  })
  const sd = Math.sqrt(variance / wSum)

  const floor = lengths.length < 4 ? 2 : 1
  const spread = Math.min(MAX_SPREAD, Math.max(floor, Math.ceil(sd)))

  return { lastStart: sorted[sorted.length - 1], cycleLength: Math.round(mean), spread, cycles: lengths.length }
}

/** The k-th upcoming period (0 = next). The margin widens the further ahead we look. */
export function nextWindow(p: Prediction, k = 0): Window {
  const expected = addDaysISO(p.lastStart, p.cycleLength * (k + 1))
  const margin = Math.min(7, Math.ceil(p.spread * Math.sqrt(k + 1)))
  return { expected, start: addDaysISO(expected, -margin), end: addDaysISO(expected, margin) }
}

/** Days in [from, to] that fall in a forecast window, today or later. */
export function predictedDays(p: Prediction, from: string, to: string, today: string, count = FORECAST_CYCLES): Set<string> {
  const days = new Set<string>()
  for (let k = 0; k < count; k++) {
    const w = nextWindow(p, k)
    let day = w.start < from ? from : w.start
    if (day < today) day = today
    const stop = w.end < to ? w.end : to
    while (day <= stop) {
      days.add(day)
      day = addDaysISO(day, 1)
    }
  }
  return days
}

/**
 * Computes logged and auto-estimated ovulation dates within [from, to], plus the next upcoming
 * ovulation date (starting from today). Manual dates always override automatic estimates.
 */
export function ovulationForRange(periods: readonly CycleInput[], from: string, to: string, today: string): OvulationMap {
  const logged = new Set<string>()
  const estimated = new Set<string>()
  const candidates: { date: string; estimated: boolean }[] = []

  if (periods.length === 0) return { logged, estimated, next: null }

  const sorted = [...periods].sort((a, b) => a.start_date.localeCompare(b.start_date))
  const pred = predictPeriod(sorted.map((p) => p.start_date))
  const stats = cycleStats(sorted)
  const typicalCycle = pred?.cycleLength ?? stats.avgCycle ?? DEFAULT_CYCLE

  const add = (date: string, isEst: boolean) => {
    candidates.push({ date, estimated: isEst })
    if (date < from || date > to) return
    if (!isEst) {
      logged.add(date)
      estimated.delete(date)
    } else if (!logged.has(date)) {
      estimated.add(date)
    }
  }

  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i]
    if (cur.ovulation_date) {
      add(cur.ovulation_date, false)
      continue
    }
    const next = sorted[i + 1]
    if (next) {
      const gap = daysBetween(cur.start_date, next.start_date)
      if (gap >= MIN_CYCLE && gap <= MAX_CYCLE) {
        add(addDaysISO(next.start_date, -LUTEAL_DAYS), true)
      }
    } else {
      // Latest cycle: estimate ovulation ~14 days before the next expected start
      const nextStart = addDaysISO(cur.start_date, typicalCycle)
      add(addDaysISO(nextStart, -LUTEAL_DAYS), true)
    }
  }

  // Project upcoming estimated ovulation dates for the next cycles
  const latestStart = sorted[sorted.length - 1].start_date
  for (let k = 1; k <= FORECAST_CYCLES; k++) {
    const futureNextStart = addDaysISO(latestStart, typicalCycle * (k + 1))
    add(addDaysISO(futureNextStart, -LUTEAL_DAYS), true)
  }

  const upcoming = candidates
    .filter((c) => c.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || Number(a.estimated) - Number(b.estimated))

  return { logged, estimated, next: upcoming[0] ?? null }
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** One-sentence summary for the Period card, or null when there is nothing useful to say. */
export function describePrediction(p: Prediction, today: string): string | null {
  const w = nextWindow(p, 0)
  const away = daysBetween(today, w.expected)
  const margin = `give or take ${plural(p.spread, 'day')}`
  if (away > 1) return `Next period expected around ${formatShort(w.expected)}, ${margin}.`
  if (away === 1) return `Next period expected around tomorrow, ${margin}.`
  if (away === 0) return `Next period expected around today, ${margin}.`
  const late = -away
  if (late <= 10) return `Your period is ${plural(late, 'day')} past the usual date. Tap "Period started" when it begins.`
  return null
}

/** Gentle heads-up for Partner view when period is active or 0–3 days away. */
export function partnerCareCue(periods: readonly CycleInput[] | undefined, today: string, name: string): { title: string; body: string } | null {
  if (!periods || periods.length === 0) return null
  const active = periods.find((p) => !p.end_date && p.start_date <= today && daysBetween(p.start_date, today) <= 14)
  if (active) {
    const day = daysBetween(active.start_date, today) + 1
    return {
      title: `Care mode · Day ${day}`,
      body: `${name} is on her period — extra warmth, comfort food & patience go a long way ❤️`,
    }
  }
  const pred = predictPeriod(periods.map((p) => p.start_date))
  if (!pred) return null
  const w = nextWindow(pred, 0)
  const away = daysBetween(today, w.expected)
  if (away >= 0 && away <= 3) {
    const when = away === 0 ? 'today' : away === 1 ? 'tomorrow' : `in ~${away} days`
    return {
      title: 'Care mode · Heads up',
      body: `${name}'s period is expected ${when} — good time for extra chai, hugs & kindness ☕❤️`,
    }
  }
  return null
}