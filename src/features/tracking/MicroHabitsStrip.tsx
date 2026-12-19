import { useState, type FormEvent } from 'react'
import { Sheet } from '@/components/Sheet'
import { hapticTap } from '@/lib/haptics'
import { useHabits } from '@/features/tracking/useHabits'

const PRESETS = [
  { emoji: '💊', title: 'Vitamins' },
  { emoji: '🧘', title: 'Stretch' },
  { emoji: '✨', title: 'Skincare' },
  { emoji: '📖', title: 'Read 10m' },
  { emoji: '☀️', title: 'Sunlight' },
] as const

const EMOJI_CHOICES = ['✨', '💊', '🧘', '📖', '☀️', '🥗', '🍵', '💪', '🎧', '🛌'] as const

export function MicroHabitsStrip({ date }: { date: string }) {
  const { habits, doneSet, doneCount, isLoading, actions } = useHabits(date)
  const [manageOpen, setManageOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [emoji, setEmoji] = useState<string>('✨')
  const [busy, setBusy] = useState(false)

  if (isLoading) return null

  const allDone = habits.length > 0 && doneCount === habits.length

  async function submitNew(e: FormEvent) {
    e.preventDefault()
    if (busy || !title.trim()) return
    setBusy(true)
    const ok = await actions.add(title, emoji)
    setBusy(false)
    if (ok) {
      setTitle('')
      setEmoji('✨')
    }
  }

  return (
    <section className="card !py-3.5" aria-labelledby="habits-heading" data-no-swipe>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 id="habits-heading" className="text-base font-bold">
            Daily habits
          </h2>
          {habits.length > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                allDone ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-chalk text-ink-mute'
              }`}
            >
              {doneCount}/{habits.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            hapticTap()
            setManageOpen(true)
          }}
          className="shrink-0 whitespace-nowrap rounded-full bg-chalk px-3 py-1 text-xs font-semibold text-ink-soft transition hover:bg-ink/10 active:scale-95"
        >
          {habits.length === 0 ? '+ Add' : 'Edit'}
        </button>
      </div>

      {habits.length === 0 ? (
        <div className="mt-2.5 flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {PRESETS.map((p) => (
            <button
              key={p.title}
              type="button"
              onClick={() => {
                hapticTap()
                void actions.add(p.title, p.emoji)
              }}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-dashed border-ink/20 bg-chalk/60 px-3 py-1.5 text-xs font-semibold text-ink-soft transition hover:border-ink/40 active:scale-95"
            >
              <span aria-hidden="true">{p.emoji}</span>
              <span>+ {p.title}</span>
            </button>
          ))}
        </div>
      ) : (
        <ul className="mt-3 flex gap-2.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="list">
          {habits.map((h) => {
            const done = doneSet.has(h.id)
            return (
              <li key={h.id} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={done}
                  onClick={() => void actions.toggle(h.id)}
                  className="flex w-[66px] flex-col items-center gap-1.5 text-center transition active:scale-90"
                >
                  <span
                    className={`relative grid h-12 w-12 place-items-center rounded-full text-xl transition ${
                      done
                        ? 'bg-emerald-500/15 ring-2 ring-emerald-500'
                        : 'bg-chalk ring-1 ring-ink/10 hover:ring-ink/25'
                    }`}
                  >
                    <span aria-hidden="true">{h.emoji}</span>
                    {done && (
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-[10px] font-extrabold text-white"
                      >
                        ✓
                      </span>
                    )}
                  </span>
                  <span className={`line-clamp-1 w-full text-[11px] font-semibold ${done ? 'text-ink' : 'text-ink-mute'}`}>
                    {h.title}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <Sheet open={manageOpen} onClose={() => setManageOpen(false)} title="Daily habits">
        <div className="space-y-4">
          <form onSubmit={(e) => void submitNew(e)} className="space-y-3">
            <div>
              <label htmlFor="habit-title" className="field-label">
                New habit
              </label>
              <input
                id="habit-title"
                type="text"
                maxLength={40}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Vitamins, Skincare, Stretch"
                className="field-input"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {EMOJI_CHOICES.map((em) => (
                <button
                  key={em}
                  type="button"
                  aria-pressed={emoji === em}
                  onClick={() => {
                    hapticTap()
                    setEmoji(em)
                  }}
                  className={`grid h-10 w-10 place-items-center rounded-xl text-lg transition active:scale-95 ${
                    emoji === em ? 'bg-ink text-chalk ring-2 ring-ink' : 'bg-chalk'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>

            <button type="submit" disabled={busy || !title.trim()} className="btn-primary w-full">
              {busy ? 'Adding…' : 'Add habit'}
            </button>
          </form>

          {habits.length > 0 && (
            <div className="border-t border-ink/10 pt-3">
              <p className="field-label mb-2">Your habits ({habits.length})</p>
              <ul className="divide-y divide-ink/10">
                {habits.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-2 py-2.5">
                    <span className="truncate text-sm font-semibold text-ink">
                      <span className="mr-2" aria-hidden="true">
                        {h.emoji}
                      </span>
                      {h.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => void actions.remove(h.id)}
                      className="link-action shrink-0 whitespace-nowrap !min-h-[32px] !border-heart-dark/30 !px-3 !text-xs !text-heart-dark"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Sheet>
    </section>
  )
}