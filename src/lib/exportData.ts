import { supabase } from '@/lib/supabase'

// Everything NumPy stores about one person, read through the same row security as the rest of the
// app, so it can only ever contain your own rows. Push keys and old notifications are left out on
// purpose: the first are secrets, the second are throwaway.

const PAGE = 1000

interface Source {
  table: string
  /** a stable order, needed so paging never skips or repeats a row */
  order: string
  owner: 'user_id' | 'owner_id' | 'id'
}

const SOURCES: Source[] = [
  { table: 'profiles', order: 'id', owner: 'id' },
  { table: 'goals', order: 'metric', owner: 'user_id' },
  { table: 'weight_logs', order: 'log_date', owner: 'user_id' },
  { table: 'water_logs', order: 'logged_at', owner: 'user_id' },
  { table: 'step_logs', order: 'log_date', owner: 'user_id' },
  { table: 'mood_logs', order: 'log_date', owner: 'user_id' },
  { table: 'food_logs', order: 'logged_at', owner: 'user_id' },
  { table: 'period_logs', order: 'start_date', owner: 'user_id' },
  { table: 'wellness_logs', order: 'log_date', owner: 'user_id' },
  { table: 'share_settings', order: 'metric', owner: 'owner_id' },
  { table: 'notification_prefs', order: 'category', owner: 'user_id' },
]

type Row = Record<string, unknown>

async function readAll(s: Source, uid: string): Promise<Row[]> {
  const rows: Row[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(s.table).select('*').eq(s.owner, uid).order(s.order, { ascending: true }).range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...(data as Row[]))
    if (!data || data.length < PAGE) return rows
  }
}

export interface Export {
  exported_at: string
  app: 'NumPy'
  data: Record<string, Row[]>
}

export async function collectExport(uid: string): Promise<Export> {
  const data: Record<string, Row[]> = {}
  for (const s of SOURCES) data[s.table] = await readAll(s, uid)
  return { exported_at: new Date().toISOString(), app: 'NumPy', data }
}

const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v !== '' && Number.isFinite(Number(v)) ? Number(v) : '')

/** One row per day: date, weight, water, steps, mood and how many meals were logged. Numbers only. */
export function dailyCsv(exp: Export): string {
  const days = new Map<string, { weight: number | ''; water: number; steps: number | ''; mood: number | ''; meals: number }>()
  const day = (d: string) => {
    let v = days.get(d)
    if (!v) days.set(d, (v = { weight: '', water: 0, steps: '', mood: '', meals: 0 }))
    return v
  }
  for (const r of exp.data.weight_logs ?? []) day(String(r.log_date)).weight = num(r.weight_kg)
  for (const r of exp.data.water_logs ?? []) day(String(r.log_date)).water += Number(r.amount_ml) || 0
  for (const r of exp.data.step_logs ?? []) day(String(r.log_date)).steps = num(r.steps)
  for (const r of exp.data.mood_logs ?? []) day(String(r.log_date)).mood = num(r.mood)
  for (const r of exp.data.food_logs ?? []) if (r.ate) day(String(r.log_date)).meals += 1

  const lines = ['date,weight_kg,water_ml,steps,mood_1_to_5,meals_logged']
  for (const d of [...days.keys()].sort()) {
    const v = days.get(d)!
    lines.push([d, v.weight, v.water, v.steps, v.mood, v.meals].join(','))
  }
  return lines.join('\n') + '\n'
}

export function download(filename: string, mime: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
