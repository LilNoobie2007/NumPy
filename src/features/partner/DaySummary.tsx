import type { ReactNode } from 'react'
import { daysBetween, formatShort } from '@/lib/dates'
import { describeWellness, MAIN_MEALS, MEAL_LABEL, MOODS, WELLNESS } from '@/lib/metrics'
import type { ShareMetric } from '@/lib/partner'
import type { DayData, Goals, PeriodRow } from '@/features/tracking/api'

function StatTile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-chalk/80 p-3">
      <dt className="text-xs font-semibold text-ink-mute">{label}</dt>
      <dd className="mt-1 text-sm font-bold text-ink">{value}</dd>
      {sub && <p className="mt-0.5 truncate text-xs text-ink-soft">{sub}</p>}
    </div>
  )
}

const NotShared = () => <span className="font-medium text-ink-mute">Not shared</span>

interface Props {
  date: string
  today: string
  data: DayData
  goals: Goals
  /** latest weight on or before `date` */
  latest: { log_date: string; weight_kg: number } | null
  /** which metrics may be shown. null means all of them, for your own data. */
  shared: Partial<Record<ShareMetric, boolean>> | null
  tracksPeriods: boolean
  /** undefined while still loading */
  periods: PeriodRow[] | undefined
}

/** A compact read-only summary of one person's day. Anything they don't share shows as "Not shared". */
export function DaySummary({ date, data: d, goals: g, latest, shared, tracksPeriods, periods }: Props) {
  const can = (m: ShareMetric) => shared === null || Boolean(shared[m])
  const mood = MOODS.find((m) => m.value === d.mood?.mood)
  const inPeriod = periods?.find((p) => p.start_date <= date && (p.end_date ?? '9999-12-31') >= date)
  const wellnessLogged = WELLNESS.filter((m) => d.wellness[m.key] !== undefined)
  const n = (v: number) => v.toLocaleString('en-IN')

  const meals = [...MAIN_MEALS, 'snack' as const].flatMap((type) =>
    d.food
      .filter((f) => f.meal_type === type)
      .map((f) => ({
        id: f.id,
        text: `${MEAL_LABEL[type]}: ${f.ate ? (f.note ?? 'Ate') : 'Skipped'}`,
      })),
  )

  return (
    <div className="space-y-3">
      {/* 2x2 primary metric tiles */}
      <dl className="grid grid-cols-2 gap-2.5">
        <StatTile
          label="Water"
          value={!can('water') ? <NotShared /> : `${n(d.waterMl)} ml`}
          sub={can('water') && g.water ? `of ${n(g.water)} ml` : undefined}
        />

        <StatTile
          label="Steps"
          value={!can('steps') ? <NotShared /> : d.steps === null ? <span className="font-medium text-ink-mute">Not logged</span> : n(d.steps)}
          sub={can('steps') && d.steps !== null && g.steps ? `of ${n(g.steps)}` : undefined}
        />

        <StatTile
          label="Weight"
          value={!can('weight') ? <NotShared /> : latest ? `${latest.weight_kg} kg` : <span className="font-medium text-ink-mute">Not logged</span>}
          sub={
            can('weight') && latest
              ? [
                  g.weight ? `target ${g.weight.target} kg` : null,
                  latest.log_date !== date ? formatShort(latest.log_date) : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || undefined
              : undefined
          }
        />

        <StatTile
          label="Mood"
          value={
            !can('mood') ? (
              <NotShared />
            ) : mood && d.mood ? (
              <>
                <span aria-hidden="true">{mood.emoji} </span>
                {mood.label}
              </>
            ) : (
              <span className="font-medium text-ink-mute">Not logged</span>
            )
          }
          sub={
            can('mood') && d.mood
              ? [d.mood.tags.join(', '), d.mood.note].filter(Boolean).join(' · ') || undefined
              : undefined
          }
        />
      </dl>

      {/* Compact secondary details */}
      <div className="space-y-2.5 border-t border-ink/10 pt-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-ink">Meals</span>
          {!can('food') ? (
            <NotShared />
          ) : meals.length === 0 ? (
            <span className="text-ink-mute">Nothing logged</span>
          ) : (
            <ul className="flex w-full flex-wrap gap-1.5">
              {meals.map((meal) => (
                <li key={meal.id} className="rounded-full bg-chalk px-3 py-1 text-xs font-medium text-ink-soft">
                  {meal.text}
                </li>
              ))}
            </ul>
          )}
        </div>

        {tracksPeriods && (
          <div className="flex items-start justify-between gap-3 border-t border-ink/10 pt-2.5">
            <span className="font-semibold text-ink">Period</span>
            <span className="text-right text-ink-soft">
              {!can('periods') ? (
                <NotShared />
              ) : periods === undefined ? (
                'Loading'
              ) : inPeriod ? (
                <>
                  Day {daysBetween(inPeriod.start_date, date) + 1}
                  {inPeriod.flow ? `, ${inPeriod.flow} flow` : ''}
                  {inPeriod.symptoms.length > 0 && <span className="block text-xs text-ink-mute">{inPeriod.symptoms.join(', ')}</span>}
                </>
              ) : (
                <span className="text-ink-mute">Not on a period</span>
              )}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-2.5">
          <span className="font-semibold text-ink">More details</span>
          {!can('wellness') ? (
            <NotShared />
          ) : wellnessLogged.length === 0 ? (
            <span className="text-ink-mute">Nothing logged</span>
          ) : (
            <ul className="flex w-full flex-wrap gap-1.5">
              {wellnessLogged.map((m) => (
                <li key={m.key} className="rounded-full bg-chalk px-3 py-1 text-xs font-medium text-ink-soft">
                  {describeWellness(m, d.wellness[m.key])}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}