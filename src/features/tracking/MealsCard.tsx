import { useState } from 'react'
import { TextSheet } from '@/components/TextSheet'
import { hapticTap } from '@/lib/haptics'
import { MAIN_MEALS, MEAL_LABEL, type MealType } from '@/lib/metrics'
import type { Actions, FoodEntry } from '@/features/tracking/api'

type NoteTarget = { kind: 'meal'; meal: MealType; id: string; initial: string } | { kind: 'snack' }

const SNACK_CHIPS_KEY = 'numpy_snack_quick_chips'
const DEFAULT_SNACKS = ['Chai + toast', 'Fruit & nuts', 'Makhana']

function readSnackChips(): string[] {
  try {
    const raw = localStorage.getItem(SNACK_CHIPS_KEY)
    if (!raw) return DEFAULT_SNACKS
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      const valid = parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 4)
      if (valid.length > 0) return valid
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_SNACKS
}

export function MealsCard({ food, actions }: { food: FoodEntry[]; actions: Actions }) {
  const [noteFor, setNoteFor] = useState<NoteTarget | null>(null)
  const [quickSnacks, setQuickSnacks] = useState<string[]>(() => readSnackChips())
  const snacks = food.filter((f) => f.meal_type === 'snack')

  function rememberSnack(label: string) {
    const clean = label.trim()
    if (!clean) return
    setQuickSnacks((cur) => {
      const next = [clean, ...cur.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 4)
      try {
        localStorage.setItem(SNACK_CHIPS_KEY, JSON.stringify(next))
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

  // Tapping the chip that is already selected clears it.
  function choose(meal: MealType, entry: FoodEntry | undefined, ate: boolean) {
    hapticTap()
    if (entry && entry.ate === ate) void actions.removeFood(entry.id)
    else void actions.setMeal({ meal, ate, existingId: entry?.id, note: entry?.note })
  }

  return (
    <section className="card" aria-labelledby="meals-heading">
      <h2 id="meals-heading" className="text-xl font-bold">
        Meals
      </h2>

      <ul className="mt-2 divide-y divide-ink/10">
        {MAIN_MEALS.map((meal) => {
          const entry = food.find((f) => f.meal_type === meal)
          return (
            <li key={meal} className="py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold">{MEAL_LABEL[meal]}</span>
                <div role="group" aria-label={`${MEAL_LABEL[meal]} status`} className="flex gap-2">
                  <button type="button" className="chip" aria-pressed={entry?.ate === true} onClick={() => choose(meal, entry, true)}>
                    Ate
                  </button>
                  <button type="button" className="chip" aria-pressed={entry?.ate === false} onClick={() => choose(meal, entry, false)}>
                    Skipped
                  </button>
                </div>
              </div>
              {entry?.ate && (
                <button
                  type="button"
                  className="link-action mt-1 text-left"
                  onClick={() => {
                    hapticTap()
                    setNoteFor({ kind: 'meal', meal, id: entry.id, initial: entry.note ?? '' })
                  }}
                >
                  {entry.note ?? '+ Add dish'}
                </button>
              )}
            </li>
          )
        })}
      </ul>

      <div className="border-t border-ink/10 pt-3">
        <div className="flex items-center justify-between gap-3">
          <span className="font-semibold">Snacks</span>
          <button
            type="button"
            className="chip"
            onClick={() => {
              hapticTap()
              setNoteFor({ kind: 'snack' })
            }}
          >
            + Custom
          </button>
        </div>

        {/* One-tap favorite snack chips */}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {quickSnacks.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                hapticTap()
                void actions.addSnack(item)
              }}
              className="rounded-full bg-chalk px-3 py-1 text-xs font-semibold text-ink-soft transition hover:bg-ink/10 active:scale-95"
            >
              + {item}
            </button>
          ))}
        </div>

        {snacks.length > 0 && (
          <ul className="mt-2.5 space-y-1">
            {snacks.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 text-sm">
                <span>{s.note ?? 'Snack'}</span>
                <button
                  type="button"
                  className="link-action"
                  onClick={() => {
                    hapticTap()
                    void actions.removeFood(s.id)
                  }}
                  aria-label={`Remove snack ${s.note ?? ''}`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <TextSheet
        open={noteFor !== null}
        onClose={() => setNoteFor(null)}
        title={noteFor?.kind === 'snack' ? 'Add a snack' : 'What did you have?'}
        label={noteFor?.kind === 'snack' ? 'Snack' : 'Meal note'}
        placeholder={noteFor?.kind === 'snack' ? 'e.g. Fruit and nuts' : 'e.g. Dal, rice and salad'}
        maxLength={140}
        initial={noteFor?.kind === 'meal' ? noteFor.initial : ''}
        allowEmpty={noteFor?.kind === 'snack'}
        onSave={(text) => {
          if (!noteFor) return Promise.resolve(false)
          hapticTap()
          if (noteFor.kind === 'snack') {
            if (text.trim()) rememberSnack(text)
            return actions.addSnack(text)
          }
          return actions.setMeal({ meal: noteFor.meal, ate: true, note: text, existingId: noteFor.id })
        }}
      />
    </section>
  )
}