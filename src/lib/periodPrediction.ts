import { addDaysISO, daysBetween, formatShort } from '@/lib/dates'

// Predicts the next period from the start dates you have logged. Plain statistics, run on your
// device: a weighted average of recent cycle lengths (newer cycles count more), and the spread
// between them as the margin. No data leaves the phone. It's an estimate, not medical advice.

export const MIN_CYCLE = 18 // shorter gaps are usually a forgotten or doubled entry
export const MAX_CYCLE = 60 // longer gaps usually mean a missed log
const MAX_USED = 6 //          only the latest cycles describe you now
const DECAY = 0.8 //           each older cycle counts 80% as much as the one after it
const MAX_SPREAD = 5
export const FORECAST_CYCLES = 3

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

/** Needs at least 3 logged periods (2 cycles). Returns null until there is enough to go on. */
export function predictPeriod(starts: readonly string[]): Prediction | null {
  const sorted = [...new Set(starts)].sort()
  const lengths = cycleLengths(sorted).slice(-MAX_USED)
  if (lengths.length < 2) return null

  let wSum = 0
  let mean = 0
  lengths.forEach((len, i) => {
    const w = DECAY ** (lengths.length - 1 - i) // newest has weight 1
    wSum += w
    mean += w * len
  })
  mean /= wSum

  let variance = 0
  lengths.forEach((len, i) => {
    variance += DECAY ** (lengths.length - 1 - i) * (len - mean) ** 2
  })
  const sd = Math.sqrt(variance / wSum)

  // few cycles = less certain, so never claim a margin under 2 days until there are 4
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
  return null // too long ago to guess; logging the latest one restarts the estimate
}
