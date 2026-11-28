import { useState } from 'react'
import { NumberSheet } from '@/components/NumberSheet'
import { ProgressBar } from '@/components/ProgressBar'
import { RING_COLORS } from '@/components/TripleHeart'
import { daysBetween } from '@/lib/dates'
import { ratio, weightRatio } from '@/lib/progress'
import type { Actions, Goals } from '@/features/tracking/api'

export function StepsCard({ steps, goal, actions }: { steps: number | null; goal: number; actions: Actions }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="card" aria-labelledby="steps-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="steps-heading" className="text-xl font-bold">
          Steps
        </h2>
        <p className="text-sm text-ink-mute">
          <span className="font-semibold text-ink">{(steps ?? 0).toLocaleString('en-IN')}</span> / {goal.toLocaleString('en-IN')}
        </p>
      </div>
      <ProgressBar value={ratio(steps, goal)} color={RING_COLORS.steps} label="Steps goal progress" />
      <button type="button" className="btn-ink mt-4 w-full !min-h-[48px]" onClick={() => setOpen(true)}>
        {steps === null ? 'Log steps' : 'Change steps'}
      </button>

      <NumberSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Log steps"
        label="Total steps for the day"
        what="your steps"
        min={0}
        max={100000}
        integer
        initial={steps}
        placeholder="For example 4,200"
        hint="Enter the day's total from your phone or watch. Saving again replaces it."
        onSave={(v) => actions.setSteps(v)}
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
}

export function WeightCard({ latest, dayWeight, goal, date, actions }: WeightProps) {
  const [open, setOpen] = useState(false)
  const progress = weightRatio(latest?.weight_kg ?? null, goal)

  let status = 'Not logged yet'
  if (latest) {
    const age = daysBetween(latest.log_date, date)
    status = age === 0 ? 'Logged on this day' : age === 1 ? 'Last logged a day earlier' : `Last logged ${age} days earlier`
  }

  return (
    <section className="card" aria-labelledby="weight-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="weight-heading" className="text-xl font-bold">
          Weight
        </h2>
        <p className="text-sm text-ink-mute">
          <span className="font-semibold text-ink">{latest ? `${latest.weight_kg} kg` : 'No entry'}</span>
          {goal && <> · target {goal.target} kg</>}
        </p>
      </div>
      <ProgressBar value={progress} color={RING_COLORS.weight} label="Progress toward target weight" />
      <p className="field-hint">{status}</p>
      <button type="button" className="btn-ink mt-3 w-full !min-h-[48px]" onClick={() => setOpen(true)}>
        {dayWeight === null ? 'Log weight' : 'Change weight'}
      </button>

      <NumberSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Log weight"
        label="Weight"
        what="your weight in kg"
        unit="kg"
        min={30}
        max={300}
        initial={dayWeight ?? latest?.weight_kg ?? null}
        placeholder="For example 62.5"
        hint="Best on an empty stomach, in the morning. Saving again replaces the day's entry."
        onSave={(v) => actions.setWeight(v)}
      />
    </section>
  )
}
