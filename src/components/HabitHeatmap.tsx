import { useMemo, useState } from 'react'
import { RING_COLORS } from '@/components/TripleHeart'
import { addDaysISO, formatDay, formatShort } from '@/lib/dates'
import { hapticTap } from '@/lib/haptics'
import { MOODS } from '@/lib/metrics'
import type { Goals, HistoryDay } from '@/features/tracking/api'

type Metric = 'water' | 'steps' | 'mood'

interface Props {
  today: string
  days: readonly HistoryDay[]
  moods: readonly { date: string; mood: number }[]
  goals: Goals
}

const WEEKS = 13 // 91 days
const TOTAL_DAYS = WEEKS * 7
const fmt = (n: number) => n.toLocaleString('en-IN')

const LEVEL_OPACITY = [0, 0.28, 0.52, 0.78, 1] as const

export function HabitHeatmap({ today, days, moods, goals }: Props) {
  const [metric, setMetric] = useState<Metric>('water')
  const [selected, setSelected] = useState<string | null>(null)

  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days])
  const moodByDate = useMemo(() => new Map(moods.map((m) => [m.date, m.mood])), [moods])

  // Build 91 dates ending today, arranged into 13 columns of 7 days
  const dates = useMemo(
    () => Array.from({ length: TOTAL_DAYS }, (_, i) => addDaysISO(today, -(TOTAL_DAYS - 1 - i))),
    [today],
  )

  const color = metric === 'water' ? RING_COLORS.water : metric === 'steps' ? RING_COLORS.steps : '#F2385A'

  function levelFor(date: string): 0 | 1 | 2 | 3 | 4 {
    if (metric === 'mood') {
      const m = moodByDate.get(date)
      if (!m) return 0
      if (m <= 2) return 1
      if (m === 3) return 2
      if (m === 4) return 3
      return 4
    }
    const row = byDate.get(date)
    if (!row) return 0
    const val = metric === 'water' ? row.water_ml : (row.steps ?? 0)
    const goal = metric === 'water' ? (goals.water ?? 2000) : (goals.steps ?? 8000)
    if (val <= 0) return 0
    const r = val / goal
    if (r >= 1) return 4
    if (r >= 0.7) return 3
    if (r >= 0.4) return 2
    return 1
  }

  function describe(date: string): string {
    if (metric === 'mood') {
      const m = MOODS.find((x) => x.value === moodByDate.get(date))
      return `${formatShort(date)} · ${m ? `${m.emoji} ${m.label}` : 'Not logged'}`
    }
    const row = byDate.get(date)
    if (metric === 'water') {
      const ml = row?.water_ml ?? 0
      if (ml <= 0) return `${formatShort(date)} · Not logged`
      const pct = goals.water ? ` (${Math.round((ml / goals.water) * 100)}%)` : ''
      return `${formatShort(date)} · ${fmt(ml)} ml${pct}`
    }
    const st = row?.steps ?? null
    if (st === null) return `${formatShort(date)} · Not logged`
    const pct = goals.steps ? ` (${Math.round((st / goals.steps) * 100)}%)` : ''
    return `${formatShort(date)} · ${fmt(st)} steps${pct}`
  }

  const activeCount = useMemo(
    () => dates.filter((d) => levelFor(d) > 0).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dates, metric, byDate, moodByDate, goals.water, goals.steps],
  )

  return (
    <section className="card" aria-labelledby="heatmap-heading" data-no-swipe>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="heatmap-heading" className="text-xl font-bold">
          90-day rhythm
        </h2>
        <div role="tablist" aria-label="Heatmap metric" className="flex gap-1 rounded-full bg-chalk p-0.5 text-xs font-semibold">
          {(['water', 'steps', 'mood'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={metric === m}
              onClick={() => {
                hapticTap()
                setMetric(m)
                setSelected(null)
              }}
              className={`rounded-full px-2.5 py-1 capitalize transition ${
                metric === m ? 'bg-ink text-chalk' : 'text-ink-soft'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {selected && (
        <div className="mt-2.5">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-xs font-semibold text-chalk"
          >
            <span>{describe(selected)}</span>
            <span aria-hidden="true" className="opacity-70">
              ×
            </span>
          </button>
        </div>
      )}

      {/* 13 columns × 7 rows filled top-to-bottom per week */}
      <div className="mt-3 grid grid-flow-col grid-rows-7 gap-1" role="grid" aria-label={`Last 90 days of ${metric}`}>
        {dates.map((date) => {
          const lvl = levelFor(date)
          const isSel = selected === date
          return (
            <button
              key={date}
              type="button"
              onClick={() => {
                hapticTap()
                setSelected(isSel ? null : date)
              }}
              aria-label={`${formatDay(date)}: ${describe(date)}`}
              aria-pressed={isSel}
              className={`aspect-square w-full rounded-[4px] transition active:scale-90 ${
                lvl === 0 ? 'bg-chalk' : ''
              } ${isSel ? 'ring-2 ring-ink' : ''}`}
              style={lvl > 0 ? { backgroundColor: color, opacity: LEVEL_OPACITY[lvl] } : undefined}
            />
          )
        })}
      </div>

      <div className="mt-2.5 flex items-center justify-between text-xs text-ink-mute">
        <span>{activeCount} active days</span>
        <div className="flex items-center gap-1" aria-hidden="true">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span
              key={lvl}
              className={`h-2.5 w-2.5 rounded-[3px] ${lvl === 0 ? 'bg-chalk' : ''}`}
              style={lvl > 0 ? { backgroundColor: color, opacity: LEVEL_OPACITY[lvl] } : undefined}
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </section>
  )
}