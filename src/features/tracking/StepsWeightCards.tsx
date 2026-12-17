import { useState } from 'react'
import { NumberSheet } from '@/components/NumberSheet'
import { ProgressBar } from '@/components/ProgressBar'
import { RING_COLORS } from '@/components/TripleHeart'
import { daysBetween } from '@/lib/dates'
import { hapticTap } from '@/lib/haptics'
import { ratio, weightRatio } from '@/lib/progress'
import type { Actions, Goals } from '@/features/tracking/api'

export function StepsCard({
  steps,
  goal,
  actions,
  restDay = false,
}: {
  steps: number | null
  goal: number
  actions: Actions
  restDay?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const done = (steps ?? 0) >= goal && goal > 0

  if (done && !expanded) {
    return (
      <section className="card !py-3.5" aria-labelledby="steps-heading">
        <button
          type="button"
          onClick={() => {
            hapticTap()
            setExpanded(true)
          }}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-marigold/15 text-xs font-extrabold text-amber-700 dark:text-marigold" aria-hidden="true">
              ✓
            </span>
            <div className="min-w-0">
              <h2 id="steps-heading" className="text-base font-bold leading-tight">
                Steps
              </h2>
              <p className="text-xs text-ink-mute">
                {(steps ?? 0).toLocaleString('en-IN')} / {goal.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-chalk px-3 py-1 text-xs font-semibold text-ink-soft">Edit</span>
        </button>
      </section>
    )
  }

  return (
    <section className="card" aria-labelledby="steps-heading">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 id="steps-heading" className="text-xl font-bold">
            Steps
          </h2>
          {restDay && (
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Rest day
            </span>
          )}
          {done && (
            <button type="button" onClick={() => setExpanded(false)} className="rounded-full bg-chalk px-2.5 py-0.5 text-xs font-semibold text-ink-mute">
              Hide
            </button>
          )}
        </div>
        <p className="text-sm text-ink-mute">
          <span className="font-semibold text-ink">{(steps ?? 0).toLocaleString('en-IN')}</span> / {goal.toLocaleString('en-IN')}
        </p>
      </div>
      <ProgressBar value={ratio(steps, goal)} color={RING_COLORS.steps} label="Steps goal progress" />
      {restDay && <p className="field-hint">Streak protected today — walk only if it feels good.</p>}
      <button
        type="button"
        className="btn-ink mt-3.5 w-full !min-h-[46px]"
        onClick={() => {
          hapticTap()
          setOpen(true)
        }}
      >
        {steps === null ? 'Log steps' : 'Update steps'}
      </button>

      <NumberSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Log steps"
        label="Today's total"
        what="your steps"
        min={0}
        max={100000}
        integer
        initial={steps}
        placeholder="e.g. 6,400"
        hint="Saving replaces today's count."
        onSave={(v) => {
          hapticTap()
          return actions.setSteps(v)
        }}
      />
    </section>
  )
}

interface WeightProps {
  /** latest weight on or before the day being viewed */
  latest: { log_date: string; weight_kg: number } | null
  /** weight logged on the day being viewed */
  dayWeight: number | null
  goal: Goals['weight']
  date: string
  actions: Actions
  blurred?: boolean
}

export function WeightCard({ latest, dayWeight, goal, date, actions, blurred = false }: WeightProps) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const progress = weightRatio(latest?.weight_kg ?? null, goal)

  const age = latest ? daysBetween(latest.log_date, date) : null
  const recentCheckIn = age !== null && age >= 0 && age < 7
  const nextDue = age !== null ? Math.max(1, 7 - age) : 0
  const blurCls = blurred ? 'blur-sm select-none transition' : 'transition'

  // Low-pressure weekly check-in: stay compact when a weigh-in happened in the last 7 days
  if (recentCheckIn && !expanded) {
    return (
      <section className="card !py-3.5" aria-labelledby="weight-heading">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              hapticTap()
              setExpanded(true)
            }}
            className="min-w-0 flex-1 text-left"
          >
            <div className="flex items-baseline gap-2">
              <h2 id="weight-heading" className="text-base font-bold">
                Weight
              </h2>
              <span className={`text-sm font-semibold text-ink-soft ${blurCls}`}>{latest?.weight_kg} kg</span>
            </div>
            <p className="text-xs text-ink-mute">
              {age === 0 ? 'Weekly check-in saved today' : `Weekly check-in · next in ${nextDue}d`}
            </p>
          </button>
          <button
            type="button"
            className="shrink-0 rounded-full bg-chalk px-3 py-1.5 text-xs font-semibold text-ink-soft transition active:scale-95"
            onClick={() => {
              hapticTap()
              setOpen(true)
            }}
          >
            Log
          </button>
        </div>

        <NumberSheet
          open={open}
          onClose={() => setOpen(false)}
          title="Weekly weigh-in"
          label="Weight"
          what="your weight in kg"
          unit="kg"
          min={30}
          max={300}
          initial={dayWeight ?? latest?.weight_kg ?? null}
          placeholder="e.g. 62.5"
          hint="Once a week is plenty for a clear trend."
          onSave={(v) => {
            hapticTap()
            return actions.setWeight(v)
          }}
        />
      </section>
    )
  }

  return (
    <section className="card" aria-labelledby="weight-heading">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 id="weight-heading" className="text-xl font-bold">
            Weight
          </h2>
          {age !== null && age >= 7 && (
            <span className="rounded-full bg-[#7B5CE6]/15 px-2.5 py-0.5 text-xs font-semibold text-[#7B5CE6]">
              Weekly check-in
            </span>
          )}
          {recentCheckIn && (
            <button type="button" onClick={() => setExpanded(false)} className="rounded-full bg-chalk px-2.5 py-0.5 text-xs font-semibold text-ink-mute">
              Hide
            </button>
          )}
        </div>
        <p className={`text-sm text-ink-mute ${blurCls}`}>
          <span className="font-semibold text-ink">{latest ? `${latest.weight_kg} kg` : '—'}</span>
          {goal && <> · {goal.target} kg</>}
        </p>
      </div>
      <ProgressBar value={progress} color={RING_COLORS.weight} label="Progress toward target weight" />
      <p className="field-hint">
        {latest ? (age === 0 ? 'Logged today' : `Last check-in ${age}d ago`) : 'Optional weekly check-in'}
      </p>
      <button
        type="button"
        className="btn-ink mt-3 w-full !min-h-[46px]"
        onClick={() => {
          hapticTap()
          setOpen(true)
        }}
      >
        {dayWeight === null ? 'Log weekly weigh-in' : 'Update weigh-in'}
      </button>

      <NumberSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Weekly weigh-in"
        label="Weight"
        what="your weight in kg"
        unit="kg"
        min={30}
        max={300}
        initial={dayWeight ?? latest?.weight_kg ?? null}
        placeholder="e.g. 62.5"
        hint="Once a week is plenty for a clear trend."
        onSave={(v) => {
          hapticTap()
          return actions.setWeight(v)
        }}
      />
    </section>
  )
}