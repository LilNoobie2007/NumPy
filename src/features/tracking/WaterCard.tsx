import { useState } from 'react'
import { NumberSheet } from '@/components/NumberSheet'
import { ProgressBar } from '@/components/ProgressBar'
import { RING_COLORS } from '@/components/TripleHeart'
import { WATER_QUICK_ML } from '@/lib/metrics'
import { ratio } from '@/lib/progress'
import type { Actions, WaterEntry } from '@/features/tracking/api'

interface Props {
  ml: number
  entries: WaterEntry[]
  goal: number
  actions: Actions
}

export function WaterCard({ ml, entries, goal, actions }: Props) {
  const [custom, setCustom] = useState(false)
  const last = entries[entries.length - 1]

  return (
    <section className="card" aria-labelledby="water-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="water-heading" className="text-xl font-bold">
          Water
        </h2>
        <p className="text-sm text-ink-mute">
          <span className="font-semibold text-ink">{ml.toLocaleString('en-IN')}</span> / {goal.toLocaleString('en-IN')} ml
        </p>
      </div>

      <ProgressBar value={ratio(ml, goal)} color={RING_COLORS.water} label="Water goal progress" />

      <div className="mt-4 grid grid-cols-3 gap-2">
        {WATER_QUICK_ML.map((amount) => (
          <button key={amount} type="button" className="btn-ink !min-h-[48px] !px-2" onClick={() => void actions.addWater(amount)}>
            +{amount} ml
          </button>
        ))}
        <button type="button" className="btn-quiet !min-h-[48px] !px-2" onClick={() => setCustom(true)}>
          Other
        </button>
      </div>

      {last && (
        <button type="button" className="link-action mt-2" onClick={() => void actions.undoWater(last.id)}>
          Undo last glass (+{last.amount_ml} ml)
        </button>
      )}

      <NumberSheet
        open={custom}
        onClose={() => setCustom(false)}
        title="Add water"
        label="Amount"
        what="an amount in ml"
        unit="ml"
        min={1}
        max={3000}
        integer
        placeholder="For example 330"
        hint="Up to 3,000 ml at a time."
        onSave={(v) => actions.addWater(v)}
      />
    </section>
  )
}
