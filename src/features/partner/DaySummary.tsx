import type { ReactNode } from 'react'
import { daysBetween, formatShort } from '@/lib/dates'
import { describeWellness, MAIN_MEALS, MEAL_LABEL, MOODS, WELLNESS } from '@/lib/metrics'
import type { ShareMetric } from '@/lib/partner'
import type { DayData, Goals, PeriodRow } from '@/features/tracking/api'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="font-semibold">{label}</dt>
      <dd className="max-w-[65%] text-right text-sm text-ink-soft">{children}</dd>
    </div>
  )
}

const NotShared = () => <span className="text-ink-mute">Not shared</span>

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

/** A read-only list of one person's day. Anything they don't share shows as "Not shared". */
export function DaySummary({ date, data: d, goals: g, latest, shared, tracksPeriods, periods }: Props) {
  const can = (m: ShareMetric) => shared === null || Boolean(shared[m])
  const mood = MOODS.find((m) => m.value === d.mood?.mood)
  const inPeriod = periods?.find((p) => p.start_date <= date && (p.end_date ?? '9999-12-31') >= date)
  const wellnessLogged = WELLNESS.filter((m) => d.wellness[m.key] !== undefined)
  const n = (v: number) => v.toLocaleString('en-IN')

  return (
    <dl className="divide-y divide-ink/10">
      <Row label="Water">{!can('water') ? <NotShared /> : g.water ? `${n(d.waterMl)} / ${n(g.water)} ml` : `${n(d.waterMl)} ml`}</Row>

      <Row label="Steps">{!can('steps') ? <NotShared /> : d.steps === null ? 'Not logged' : g.steps ? `${n(d.steps)} / ${n(g.steps)}` : n(d.steps)}</Row>

      <Row label="Weight">
        {!can('weight') ? (
          <NotShared />
        ) : latest ? (
          <>
            {latest.weight_kg} kg{latest.log_date !== date && <> (logged {formatShort(latest.log_date)})</>}
            {g.weight && <> · target {g.weight.target} kg</>}
          </>
        ) : (
          'Not logged'
        )}
      </Row>

      <Row label="Mood">
        {!can('mood') ? (
          <NotShared />
        ) : mood && d.mood ? (
          <>
            <span aria-hidden="true">{mood.emoji} </span>
            {mood.label}
            {d.mood.tags.length > 0 && <span className="block">{d.mood.tags.join(', ')}</span>}
            {d.mood.note && <span className="block">{d.mood.note}</span>}
          </>
        ) : (
          'Not logged'
        )}
      </Row>

      <Row label="Meals">
        {!can('food') ? (
          <NotShared />
        ) : d.food.length === 0 ? (
          'Nothing logged'
        ) : (
          <ul className="space-y-0.5">
            {[...MAIN_MEALS, 'snack' as const].flatMap((type) =>
              d.food
                .filter((f) => f.meal_type === type)
                .map((f) => (
                  <li key={f.id}>
                    {MEAL_LABEL[type]}: {f.ate ? (f.note ?? 'Ate') : 'Skipped'}
                  </li>
                )),
            )}
          </ul>
        )}
      </Row>

      {tracksPeriods && (
        <Row label="Period">
          {!can('periods') ? (
            <NotShared />
          ) : periods === undefined ? (
            'Loading'
          ) : inPeriod ? (
            <>
              Day {daysBetween(inPeriod.start_date, date) + 1}
              {inPeriod.flow ? `, ${inPeriod.flow} flow` : ''}
              {inPeriod.symptoms.length > 0 && <span className="block">{inPeriod.symptoms.join(', ')}</span>}
            </>
          ) : (
            'Not on a period'
          )}
        </Row>
      )}

      <Row label="More details">
        {!can('wellness') ? (
          <NotShared />
        ) : wellnessLogged.length === 0 ? (
          'Nothing logged'
        ) : (
          <ul className="space-y-0.5">
            {wellnessLogged.map((m) => (
              <li key={m.key}>{describeWellness(m, d.wellness[m.key])}</li>
            ))}
          </ul>
        )}
      </Row>
    </dl>
  )
}
