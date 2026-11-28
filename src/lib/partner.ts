// Partner-linking helpers. The alphabet matches the database: no I, O, 0 or 1.

/** Turns whatever someone types or pastes into "K7M-4QT" as they go. */
export function formatCodeInput(raw: string): string {
  const chars = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
  return chars.length > 3 ? `${chars.slice(0, 3)}-${chars.slice(3)}` : chars
}

/** A friendly problem with the code, or null if it looks valid. Saves a wrong guess from counting against the attempt limit. */
export function checkCode(code: string): string | null {
  const chars = code.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (chars.length !== 6) return 'Codes have 6 characters, like K7M-4QT.'
  if (/[IO01]/.test(chars)) return 'Codes never use the letters I and O or the numbers 0 and 1. Check for a mix-up.'
  return null
}

/** What to tell the person for each answer redeem_invite_code can give. */
export const REDEEM_MESSAGES: Record<string, string> = {
  invalid: "That code didn't work. It may have expired or already been used. Ask your partner for a new one.",
  rate_limited: 'Too many tries. Wait 15 minutes, then try again.',
  already_linked: "You're already linked to a partner.",
  own_code: "That's your own code. Send it to your partner and ask them to enter it.",
  not_authenticated: 'Your session ended. Sign in again.',
}

export function formatRemaining(ms: number): string {
  if (ms <= 0) return 'expired'
  const minutes = Math.max(1, Math.ceil(ms / 60_000))
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

export type ShareMetric = 'weight' | 'water' | 'steps' | 'mood' | 'food' | 'wellness' | 'periods'

export const SHARE_ITEMS: readonly { metric: ShareMetric; label: string; hint: string }[] = [
  { metric: 'weight', label: 'Weight', hint: 'Your logged weight and target.' },
  { metric: 'water', label: 'Water', hint: 'Your daily total and goal.' },
  { metric: 'steps', label: 'Steps', hint: 'Your daily steps and goal.' },
  { metric: 'mood', label: 'Mood', hint: 'Your mood, tags and the note you add.' },
  { metric: 'food', label: 'Meals', hint: 'Ate or skipped, and anything you write about a meal.' },
  { metric: 'wellness', label: 'More details', hint: 'Sleep, workouts, vitals and the other extras.' },
  { metric: 'periods', label: 'Periods', hint: 'Start and end days, flow and symptoms. Private until you turn it on.' },
]

/** Everything is shared once linked, except periods, which stay private until the person opts in. */
export const defaultShared = (metric: ShareMetric) => metric !== 'periods'
