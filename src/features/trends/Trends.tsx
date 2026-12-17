import { useMemo, useState } from 'react'
import { RING_COLORS } from '@/components/TripleHeart'
import { BarChart, LineChart, type Point } from '@/components/charts'
import { addDaysISO, formatDay, formatShort, todayISO } from '@/lib/dates'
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

/** 7-day rolling average for every date in `days`, computed across the wider history map. */
function movingAverage7d(days: readonly string[], byDate: ReadonlyMap<string, { weight_kg: number | null }>): Point[] {
  return days.map((d) => {
    const vals: number[] = []
    for (let k = 0; k < 7; k++) {
      const w = byDate.get(addDaysISO(d, -k))?.weight_kg
      if (w !== null && w !== undefined) vals.push(w)
    }
    if (vals.length === 0) return { date: d, value: null }
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length
    return { date: d, value: Number(avg.toFixed(2)) }
  })
}

function Empty({ what }: { what: string }) {
  return <p className="mt-3 text-sm text-ink-soft">No {what} logged yet.</p>
}

function InspectPill({ text, onClear }: { text: string; onClear: () => void }) {
  return (
    <button
      type="button"
      onClick={onClear}
      aria-label={`Clear selected day: ${text}`}
      className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-xs font-semibold text-chalk transition active:scale-[0.98]"
    >
      <span className="truncate">{text}</span>
      <span aria-hidden="true" className="opacity-70">
        ×
      </span>
    </button>
  )
}

export default function Trends() {
  const [range, setRange] = useState<Range>(7)
  const [waterDay, setWaterDay] = useState<string | null>(null)
  const [stepsDay, setStepsDay] = useState<string | null>(null)
  const [weightDay, setWeightDay] = useState<string | null>(null)
  const [moodDay, setMoodDay] = useState<string | null>(null)

  const goals = useGoals()
  const history = useHistory(60)
  const today = todayISO()

  function switchRange(next: Range) {
    setRange(next)
    setWaterDay(null)
    setStepsDay(null)
    setWeightDay(null)
    setMoodDay(null)
  }

  const days = useMemo(() => Array.from({ length: range }, (_, i) => addDaysISO(today, -(range - 1 - i))), [range, today])
  const byDate = useMemo(() => new Map((history.data?.days ?? []).map((d) => [d.date, d])), [history.data])
  const moodByDate = useMemo(() => new Map((history.data?.moods ?? []).map((m) => [m.date, m.mood])), [history.data])

  const g = goals.data
  const water: Point[] = days.map((d) => ({ date: d, value: byDate.get(d)?.water_ml ?? null }))
  const steps: Point[] = days.map((d) => ({ date: d, value: byDate.get(d)?.steps ?? null }))
  const weight: Point[] = days.map((d) => ({ date: d, value: byDate.get(d)?.weight_kg ?? null }))
  const weightTrend = useMemo(() => movingAverage7d(days, byDate), [days, byDate])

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

  const selectedWater = waterDay ? (water.find((p) => p.date === waterDay) ?? null) : null
  const selectedSteps = stepsDay ? (steps.find((p) => p.date === stepsDay) ?? null) : null
  const selectedWeight = weightDay ? (weight.find((p) => p.date === weightDay) ?? null) : null
  const selectedMood = moodDay ? MOODS.find((x) => x.value === moodByDate.get(moodDay)) : null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Trends</h1>
        <div role="group" aria-label="Time range" className="flex gap-2">
          <button type="button" className="chip" aria-pressed={range === 7} onClick={() => switchRange(7)}>
            7 days
          </button>
          <button type="button" className="chip" aria-pressed={range === 30} onClick={() => switchRange(30)}>
            30 days
          </button>
        </div>
      </div>

      {g.water && waterStats && (
        <section className="card" aria-labelledby="trend-water">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="trend-water" className="text-xl font-bold">
              Water
            </h2>
            {selectedWater ? (
              <InspectPill
                text={
                  selectedWater.value && selectedWater.value > 0
                    ? `${formatShort(selectedWater.date)} · ${fmt(selectedWater.value)} ml (${Math.round((selectedWater.value / g.water) * 100)}%)`
                    : `${formatShort(selectedWater.date)} · Not logged`
                }
                onClear={() => setWaterDay(null)}
              />
            ) : (
              waterStats.count > 0 && <span className="text-xs text-ink-mute">Goal {fmt(g.water)} ml</span>
            )}
          </div>
          {waterStats.count === 0 ? (
            <Empty what="water" />
          ) : (
            <>
              <div className="mt-3">
                <BarChart
                  points={water}
                  goal={g.water}
                  color={RING_COLORS.water}
                  selectedDate={waterDay}
                  onSelect={(pt) => setWaterDay(pt?.date ?? null)}
                  label={`Water for the last ${range} days. Average ${fmt(waterStats.avg)} ml. Goal met on ${waterStats.met} of ${range} days.`}
                />
              </div>
              <p className="mt-2 text-sm text-ink-soft">
                Avg {fmt(waterStats.avg)} ml · {waterStats.met}/{range} days hit
              </p>
            </>
          )}
        </section>
      )}

      {g.steps && stepStats && (
        <section className="card" aria-labelledby="trend-steps">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="trend-steps" className="text-xl font-bold">
              Steps
            </h2>
            {selectedSteps ? (
              <InspectPill
                text={
                  selectedSteps.value !== null
                    ? `${formatShort(selectedSteps.date)} · ${fmt(selectedSteps.value)} steps (${Math.round((selectedSteps.value / g.steps) * 100)}%)`
                    : `${formatShort(selectedSteps.date)} · Not logged`
                }
                onClear={() => setStepsDay(null)}
              />
            ) : (
              stepStats.count > 0 && <span className="text-xs text-ink-mute">Goal {fmt(g.steps)}</span>
            )}
          </div>
          {stepStats.count === 0 ? (
            <Empty what="steps" />
          ) : (
            <>
              <div className="mt-3">
                <BarChart
                  points={steps}
                  goal={g.steps}
                  color={RING_COLORS.steps}
                  selectedDate={stepsDay}
                  onSelect={(pt) => setStepsDay(pt?.date ?? null)}
                  label={`Steps for the last ${range} days. Average ${fmt(stepStats.avg)}. Goal met on ${stepStats.met} of ${range} days.`}
                />
              </div>
              <p className="mt-2 text-sm text-ink-soft">
                Avg {fmt(stepStats.avg)} · {stepStats.met}/{range} days hit
              </p>
            </>
          )}
        </section>
      )}

      <section className="card" aria-labelledby="trend-weight">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="trend-weight" className="text-xl font-bold">
            Weight
          </h2>
          {selectedWeight && selectedWeight.value !== null ? (
            <InspectPill
              text={`${formatShort(selectedWeight.date)} · ${selectedWeight.value} kg${
                g.weight
                  ? selectedWeight.value === g.weight.target
                    ? ' · at target'
                    : ` · ${Math.abs(selectedWeight.value - g.weight.target).toFixed(1)} kg to go`
                  : ''
              }`}
              onClear={() => setWeightDay(null)}
            />
          ) : (
            loggedWeights.length > 0 && <span className="text-xs text-ink-mute">7-day avg ribbon</span>
          )}
        </div>
        {loggedWeights.length === 0 ? (
          <Empty what="weight" />
        ) : (
          <>
            <div className="mt-3">
              <LineChart
                points={weight}
                trend={weightTrend}
                target={g.weight?.target}
                color={RING_COLORS.weight}
                unit="kg"
                selectedDate={weightDay}
                onSelect={(pt) => setWeightDay(pt?.date ?? null)}
                label={`Weight for the last ${range} days. Latest ${loggedWeights[loggedWeights.length - 1].value} kg.`}
              />
            </div>
            <p className="mt-2 text-sm text-ink-soft">
              Latest {loggedWeights[loggedWeights.length - 1].value} kg
              {weightChange !== null && <> · {weightChange === 0 ? 'steady' : `${weightChange > 0 ? '+' : '−'}${Math.abs(weightChange).toFixed(1)} kg`}</>}
              {g.weight && <> · target {g.weight.target} kg</>}
            </p>
          </>
        )}
      </section>

      <section className="card" aria-labelledby="trend-mood">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="trend-mood" className="text-xl font-bold">
            Mood
          </h2>
          {moodDay ? (
            <InspectPill
              text={`${formatShort(moodDay)} · ${selectedMood ? `${selectedMood.emoji} ${selectedMood.label}` : 'Not logged'}`}
              onClear={() => setMoodDay(null)}
            />
          ) : (
            loggedMoods.length > 0 && <span className="text-xs text-ink-mute">Tap to inspect</span>
          )}
        </div>
        {loggedMoods.length === 0 ? (
          <Empty what="mood" />
        ) : (
          <>
            <ol className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${range === 7 ? 7 : 10}, minmax(0, 1fr))` }}>
              {days.map((d) => {
                const m = MOODS.find((x) => x.value === moodByDate.get(d))
                const active = moodDay === d
                return (
                  <li key={d}>
                    <button
                      type="button"
                      onClick={() => setMoodDay(active ? null : d)}
                      aria-pressed={active}
                      aria-label={`${formatDay(d)}: ${m ? m.label : 'no entry'}`}
                      className={`grid aspect-square w-full place-items-center rounded-xl bg-chalk text-lg transition active:scale-95 ${
                        active ? 'ring-2 ring-ink' : ''
                      }`}
                    >
                      <span aria-hidden="true">{m ? m.emoji : '·'}</span>
                    </button>
                  </li>
                )
              })}
            </ol>
            {moodAvg !== null && (
              <p className="mt-2 text-sm text-ink-soft">
                Avg {moodAvg.toFixed(1)}/5 across {loggedMoods.length}d
              </p>
            )}
          </>
        )}
      </section>
    </div>
  )
}