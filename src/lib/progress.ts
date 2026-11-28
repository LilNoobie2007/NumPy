import { addDaysISO } from '@/lib/dates'

export const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0)

/** Progress toward a daily goal, 0 to 1. */
export function ratio(value: number | null | undefined, goal: number | null | undefined): number {
  if (!value || !goal || goal <= 0) return 0
  return clamp01(value / goal)
}

/**
 * Progress toward a target weight, 0 to 1. Works for losing and gaining:
 * how far the latest weight has moved from the starting weight toward the target.
 */
export function weightRatio(current: number | null, goal?: { start: number; target: number }): number {
  if (current === null || !goal) return 0
  if (goal.start === goal.target) return 1
  return clamp01((goal.start - current) / (goal.start - goal.target))
}

/**
 * Consecutive days (ending today, or yesterday if today isn't done yet) in `met`.
 * Today only extends the streak once it is done, it never breaks it.
 */
export function streak(met: ReadonlySet<string>, today: string): number {
  let day = met.has(today) ? today : addDaysISO(today, -1)
  let n = 0
  while (met.has(day)) {
    n += 1
    day = addDaysISO(day, -1)
  }
  return n
}
