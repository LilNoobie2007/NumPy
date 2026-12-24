export type NotifCategory = 'water' | 'steps' | 'weight' | 'food' | 'mood' | 'period' | 'goals' | 'partner'

export interface Notif {
  id: string
  category: NotifCategory
  kind: 'reminder' | 'congrats' | 'partner' | 'test' | 'poke' | 'reaction'
  body: string
  created_at: string
  read_at: string | null
}

/** Reminders a person can switch on or off and time. Goals and partner messages have no time. */
export const REMINDERS: { category: NotifCategory; label: string; hint: string; defaultTime: string; needsPeriods?: boolean }[] = [
  { category: 'weight', label: 'Weigh-in', hint: 'Skipped if you already logged today', defaultTime: '07:30' },
  { category: 'water', label: 'Water', hint: 'Only while you are short of your goal', defaultTime: '11:00' },
  { category: 'food', label: 'Meals', hint: 'Skipped once you log a meal', defaultTime: '13:30' },
  { category: 'steps', label: 'Steps', hint: 'Only while you are short of your goal', defaultTime: '18:00' },
  { category: 'period', label: 'Period still open', hint: 'Only when a period has no end date', defaultTime: '20:00', needsPeriods: true },
  { category: 'mood', label: 'Mood', hint: 'Skipped if you already logged today', defaultTime: '21:00' },
]

export const CATEGORY_LABEL: Record<NotifCategory, string> = {
  water: 'Water',
  steps: 'Steps',
  weight: 'Weight',
  food: 'Meals',
  mood: 'Mood',
  period: 'Period',
  goals: 'Goal done',
  partner: 'Your partner',
}

export const MIN_REMINDER_TIME = '05:00'
export const MAX_REMINDER_TIME = '23:30'

/** "HH:MM:SS" from the database to "HH:MM" for a time input. */
export const hhmm = (t: string) => t.slice(0, 5)

/** True when a time (HH:MM) falls inside quiet hours. Handles windows that cross midnight. */
export function inQuietHours(t: string, start: string, end: string): boolean {
  const [s, e, x] = [hhmm(start), hhmm(end), hhmm(t)]
  if (s === e) return false
  return s < e ? x >= s && x < e : x >= s || x < e
}

/** "just now", "5 min ago", "2 h ago", "Yesterday", "12 Nov". */
export function timeAgo(iso: string, now = Date.now()): string {
  const mins = Math.floor((now - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'Yesterday'
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}