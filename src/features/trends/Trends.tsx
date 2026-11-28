import { useMemo, useState } from 'react'
import { RING_COLORS } from '@/components/TripleHeart'
import { BarChart, LineChart, type Point } from '@/components/charts'
import { addDaysISO, formatDay, todayISO } from '@/lib/dates'
import { MOODS } from '@/lib/metrics'
import { useGoals, useHistory } from '@/features/tracking/api'

type Range = 7 | 30
const fmt = (n: number) => n.toLocaleString('en-IN')

function dayStats(points: Point[], goal: number) {
  const logged = points.map((p) => p.value).filter((v): v is number => v !== null && v > 0)
  const avg = logged.length ? Math.round(logged.reduce((a, b) => a + b, 0) / logged.length) : 0
  const met = logged.filter((v) => v >= goal).length
  return { count: logged.length, avg, met }
}

function Empty({ what }: { what: string }) {
  return <p className="mt-3 text-sm text-ink-soft">No {what} logged in this period yet.</p>
}

export default function Trends() {
  const [range, setRange] = useState<Range>(7)
  const goals = useGoals()
  const history = useHistory(60)
  const today = todayISO()

  const days = useMemo(() => Array.from({ length: range }, (_, i) => addDaysISO(today, -(range - 1 - i))), [range, today])
  const byDate = useMemo(() => new Map((history.data?.days ?? []).map((d) => [d.date, d])), [history.data])
  const moodByDate = useMemo(() => new Map((history.data?.moods ?? []).map((m) => [m.date, m.mood])), [history.data])

  const g = goals.data
  const water: Point[] = days.map((d) => ({ date: d, value: byDate.get(d)?.water_ml ?? null }))
  const steps: Point[] = days.map((d) => ({ date: d, value: byDate.get(d)?.steps ?? null }))
  const weight: Point[] = days.map((d) => ({ date: d, value: byDate.get(d)?.weight_kg ?? null }))

  const loggedWeights = weight.filter((p): p is { date: string; value: number } => p.value !== null)
  const weightChange = loggedWeights.length > 1 ? loggedWeights[loggedWeights.length - 1].value - loggedWeights[0].value : null

  const loggedMoods = days.map((d) => moodByDate.get(d)).filter((m): m is number => m !== undefined)
  const moodAvg = loggedMoods.length ? loggedMoods.reduce((a, b) => a + b, 0) / loggedMoods.length : null

  if (history.isLoading || goals.isLoading) {
    return <div role="status" aria-busy="true" aria-label="Loading trends" className="h-64 animate-pulse rounded-3xl bg-ink/5" />
  }
  if (history.isError || goals.isError || !g) {
    return (
      <div className="card text-center" role="alert">
        <h1 className="text-xl font-bold">Couldn't load your trends</h1>
        <p className="mt-1 text-ink-soft">Check your connection, then try again.</p>
        <button
          type="button"
          className="btn-ink mt-4"
          onClick={() => {
            void history.refetch()
            void goals.refetch()
          }}
        >
          Try again
        </button>
      </div>
    )
  }

  const waterStats = g.water ? dayStats(water, g.water) : null
  const stepStats = g.steps ? dayStats(steps, g.steps) : null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Trends</h1>
        <div role="group" aria-label="Time range" className="flex gap-2">
          <button type="button" className="chip" aria-pressed={range === 7} onClick={() => setRange(7)}>
            7 days
          </button>
          <button type="button" className="chip" aria-pressed={range === 30} onClick={() => setRange(30)}>
            30 days
          </button>
        </div>
      </div>

      {g.water && waterStats && (
        <section className="card" aria-labelledby="trend-water">
          <h2 id="trend-water" className="text-xl font-bold">
            Water
          </h2>
          <p className="text-sm text-ink-mute">Solid bars reached your {fmt(g.water)} ml goal.</p>
          {waterStats.count === 0 ? (
            <Empty what="water" />
          ) : (
            <>
              <div className="mt-3">
                <BarChart
                  points={water}
                  goal={g.water}
                  color={RING_COLORS.water}
                  label={`Water for the last ${range} days. Average ${fmt(waterStats.avg)} ml. Goal met on ${waterStats.met} of ${range} days.`}
                />
              </div>
              <p className="mt-2 text-sm text-ink-soft">
                Average {fmt(waterStats.avg)} ml on days you logged · goal met on {waterStats.met} of {range} days
              </p>
            </>
          )}
        </section>
      )}

      {g.steps && stepStats && (
        <section className="card" aria-labelledby="trend-steps">
          <h2 id="trend-steps" className="text-xl font-bold">
            Steps
          </h2>
          <p className="text-sm text-ink-mute">Solid bars reached your {fmt(g.steps)} step goal.</p>
          {stepStats.count === 0 ? (
            <Empty what="steps" />
          ) : (
            <>
              <div className="mt-3">
                <BarChart
                  points={steps}
                  goal={g.steps}
                  color={RING_COLORS.steps}
                  label={`Steps for the last ${range} days. Average ${fmt(stepStats.avg)}. Goal met on ${stepStats.met} of ${range} days.`}
                />
              </div>
              <p className="mt-2 text-sm text-ink-soft">
                Average {fmt(stepStats.avg)} on days you logged · goal met on {stepStats.met} of {range} days
              </p>
            </>
          )}
        </section>
      )}

      <section className="card" aria-labelledby="trend-weight">
        <h2 id="trend-weight" className="text-xl font-bold">
          Weight
        </h2>
        {g.weight && <p className="text-sm text-ink-mute">The dashed line is your {g.weight.target} kg target.</p>}
        {loggedWeights.length === 0 ? (
          <Empty what="weight" />
        ) : (
          <>
            <div className="mt-3">
              <LineChart
                points={weight}
                target={g.weight?.target}
                color={RING_COLORS.weight}
                unit="kg"
                label={`Weight for the last ${range} days. Latest ${loggedWeights[loggedWeights.length - 1].value} kg.`}
              />
            </div>
            <p className="mt-2 text-sm text-ink-soft">
              Latest {loggedWeights[loggedWeights.length - 1].value} kg
              {weightChange !== null && <> · {weightChange === 0 ? 'no change' : `${weightChange > 0 ? '+' : '−'}${Math.abs(weightChange).toFixed(1)} kg`} in this period</>}
              {weightChange === null && <> · log on two different days to see the change</>}
            </p>
          </>
        )}
      </section>

      <section className="card" aria-labelledby="trend-mood">
        <h2 id="trend-mood" className="text-xl font-bold">
          Mood
        </h2>
        {loggedMoods.length === 0 ? (
          <Empty what="mood" />
        ) : (
          <>
            <ol className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${range === 7 ? 7 : 10}, minmax(0, 1fr))` }}>
              {days.map((d) => {
                const m = MOODS.find((x) => x.value === moodByDate.get(d))
                return (
                  <li key={d} title={`${formatDay(d)}: ${m ? m.label : 'no entry'}`} className="grid aspect-square place-items-center rounded-xl bg-chalk text-lg">
                    <span aria-hidden="true">{m ? m.emoji : '·'}</span>
                    <span className="sr-only">
                      {formatDay(d)}: {m ? m.label : 'no entry'}
                    </span>
                  </li>
                )
              })}
            </ol>
            {moodAvg !== null && <p className="mt-2 text-sm text-ink-soft">Average {moodAvg.toFixed(1)} out of 5 across {loggedMoods.length} {loggedMoods.length === 1 ? 'day' : 'days'}</p>}
          </>
        )}
      </section>
    </div>
  )
}
