const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date as YYYY-MM-DD (not UTC), which is what log_date columns expect. */
export function todayISO(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The latest date of birth that is still 18 or older, as YYYY-MM-DD. */
export function latestAdultDob(now: Date = new Date()): string {
  return todayISO(new Date(now.getFullYear() - 18, now.getMonth(), now.getDate()))
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDaysISO(iso: string, n: number): string {
  const d = parseISO(iso)
  d.setDate(d.getDate() + n)
  return todayISO(d)
}

/** Whole days from a to b (b minus a). Uses UTC so daylight-saving changes can't skew it. */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000)
}

export const minISO = (a: string, b: string) => (a <= b ? a : b)

const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
const shortFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })

/** "Sat, 14 Nov" */
export const formatDay = (iso: string) => dayFmt.format(parseISO(iso))
/** "14 Nov" */
export const formatShort = (iso: string) => shortFmt.format(parseISO(iso))

export function dayLabel(iso: string, today: string): string {
  if (iso === today) return 'Today'
  if (iso === addDaysISO(today, -1)) return 'Yesterday'
  return formatDay(iso)
}

export function userTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
  } catch {
    return 'Asia/Kolkata'
  }
}
