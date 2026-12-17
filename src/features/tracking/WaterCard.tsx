import { useState } from 'react'
import { NumberSheet } from '@/components/NumberSheet'
import { PaceGauge } from '@/components/PaceGauge'
import { hapticTap } from '@/lib/haptics'
import { WATER_QUICK_ML } from '@/lib/metrics'
import type { Actions, WaterEntry } from '@/features/tracking/api'

const CUSTOM_KEY = 'numpy_water_custom_ml'

function readCustomChip(): number | null {
  try {
    const raw = Number(localStorage.getItem(CUSTOM_KEY))
    if (Number.isInteger(raw) && raw >= 50 && raw <= 3000 && !WATER_QUICK_ML.includes(raw as (typeof WATER_QUICK_ML)[number])) {
      return raw
    }
  } catch {
    // Ignore storage access errors
  }
  return null
}

interface Props {
  ml: number
  entries: WaterEntry[]
  goal: number
  actions: Actions
  isToday?: boolean
}

export function WaterCard({ ml, entries, goal, actions, isToday = true }: Props) {
  const [customOpen, setCustomOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [savedChip, setSavedChip] = useState<number | null>(() => readCustomChip())

  const done = ml >= goal && goal > 0
  const last = entries[entries.length - 1]

  async function addAmount(amount: number, remember = false) {
    hapticTap()
    if (remember && !WATER_QUICK_ML.includes(amount as (typeof WATER_QUICK_ML)[number])) {
      try {
        localStorage.setItem(CUSTOM_KEY, String(amount))
      } catch {
        // Ignore storage errors
      }
      setSavedChip(amount)
    }
    return actions.addWater(amount)
  }

  // Auto-collapse into a clean 1-line trophy strip once daily goal is met
  if (done && !expanded) {
    return (
      <section className="card !py-3.5" aria-labelledby="water-heading">
        <button
          type="button"
          onClick={() => {
            hapticTap()
            setExpanded(true)
          }}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sea/15 text-xs font-extrabold text-sea" aria-hidden="true">
              ✓
            </span>
            <div className="min-w-0">
              <h2 id="water-heading" className="text-base font-bold leading-tight">
                Water
              </h2>
              <p className="text-xs text-ink-mute">
                {ml.toLocaleString('en-IN')} / {goal.toLocaleString('en-IN')} ml
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-chalk px-3 py-1 text-xs font-semibold text-ink-soft">Add</span>
        </button>
      </section>
    )
  }

  const chips = savedChip ? [...WATER_QUICK_ML, savedChip] : [...WATER_QUICK_ML]

  return (
    <section className="card" aria-labelledby="water-heading">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 id="water-heading" className="text-xl font-bold">
            Water
          </h2>
          {done && (
            <button type="button" onClick={() => setExpanded(false)} className="rounded-full bg-chalk px-2.5 py-0.5 text-xs font-semibold text-ink-mute">
              Hide
            </button>
          )}
        </div>
        <p className="text-sm text-ink-mute">
          <span className="font-semibold text-ink">{ml.toLocaleString('en-IN')}</span> / {goal.toLocaleString('en-IN')} ml
        </p>
      </div>

      <PaceGauge current={ml} goal={goal} isToday={isToday} />

      <div className={`mt-3.5 grid gap-2 ${chips.length >= 3 ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {chips.map((amount) => (
          <button
            key={amount}
            type="button"
            className="btn-ink !min-h-[46px] !px-2 text-sm"
            onClick={() => void addAmount(amount)}
          >
            +{amount} ml{amount === savedChip ? ' ★' : ''}
          </button>
        ))}
        <button type="button" className="btn-quiet !min-h-[46px] !px-2 text-sm" onClick={() => setCustomOpen(true)}>
          Other
        </button>
      </div>

      {last && (
        <button
          type="button"
          className="link-action mt-2"
          onClick={() => {
            hapticTap()
            void actions.undoWater(last.id)
          }}
        >
          Undo +{last.amount_ml} ml
        </button>
      )}

      <NumberSheet
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        title="Add water"
        label="Amount"
        what="an amount in ml"
        unit="ml"
        min={1}
        max={3000}
        integer
        placeholder="e.g. 650 (saved as quick-chip)"
        hint="Saved automatically as your ★ quick-chip."
        onSave={(v) => addAmount(v, true)}
      />
    </section>
  )
}