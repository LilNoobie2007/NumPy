import { useState } from 'react'
import { TextSheet } from '@/components/TextSheet'
import { MAIN_MEALS, MEAL_LABEL, type MealType } from '@/lib/metrics'
import type { Actions, FoodEntry } from '@/features/tracking/api'

type NoteTarget = { kind: 'meal'; meal: MealType; id: string; initial: string } | { kind: 'snack' }

export function MealsCard({ food, actions }: { food: FoodEntry[]; actions: Actions }) {
  const [noteFor, setNoteFor] = useState<NoteTarget | null>(null)
  const snacks = food.filter((f) => f.meal_type === 'snack')

  // Tapping the chip that is already selected clears it.
  function choose(meal: MealType, entry: FoodEntry | undefined, ate: boolean) {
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
                  onClick={() => setNoteFor({ kind: 'meal', meal, id: entry.id, initial: entry.note ?? '' })}
                >
                  {entry.note ?? 'Add what you had'}
                </button>
              )}
            </li>
          )
        })}
      </ul>

      <div className="border-t border-ink/10 pt-3">
        <div className="flex items-center justify-between gap-3">
          <span className="font-semibold">Snacks</span>
          <button type="button" className="chip" onClick={() => setNoteFor({ kind: 'snack' })}>
            Add snack
          </button>
        </div>
        {snacks.length > 0 && (
          <ul className="mt-2 space-y-1">
            {snacks.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 text-sm">
                <span>{s.note ?? 'Snack'}</span>
                <button type="button" className="link-action" onClick={() => void actions.removeFood(s.id)} aria-label={`Remove snack ${s.note ?? ''}`}>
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
        placeholder={noteFor?.kind === 'snack' ? 'For example fruit and nuts' : 'For example dal, rice and salad'}
        maxLength={140}
        initial={noteFor?.kind === 'meal' ? noteFor.initial : ''}
        allowEmpty={noteFor?.kind === 'snack'}
        onSave={(text) => {
          if (!noteFor) return Promise.resolve(false)
          return noteFor.kind === 'snack'
            ? actions.addSnack(text)
            : actions.setMeal({ meal: noteFor.meal, ate: true, note: text, existingId: noteFor.id })
        }}
      />
    </section>
  )
}
