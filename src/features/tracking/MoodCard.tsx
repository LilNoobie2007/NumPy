import { useEffect, useState, type FormEvent } from 'react'
import { Sheet } from '@/components/Sheet'
import { MOODS, MOOD_TAGS } from '@/lib/metrics'
import type { Actions, MoodEntry } from '@/features/tracking/api'

const NOTE_MAX = 280

export function MoodCard({ mood, actions }: { mood: MoodEntry | null; actions: Actions }) {
  const [open, setOpen] = useState(false)
  const current = MOODS.find((m) => m.value === mood?.mood)

  return (
    <section className="card" aria-labelledby="mood-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="mood-heading" className="text-xl font-bold">
          Mood
        </h2>
        <p className="text-sm text-ink-mute">{current ? current.label : 'How are you feeling?'}</p>
      </div>

      <div role="group" aria-label="Pick your mood" className="mt-3 grid grid-cols-5 gap-2">
        {MOODS.map((m) => (
          <button
            key={m.value}
            type="button"
            aria-label={m.label}
            aria-pressed={mood?.mood === m.value}
            className="grid aspect-square w-full place-items-center rounded-2xl bg-chalk text-3xl transition active:scale-95 aria-pressed:bg-heart-soft aria-pressed:ring-2 aria-pressed:ring-heart-deep"
            onClick={() => void actions.setMood({ mood: m.value, tags: mood?.tags ?? [], note: mood?.note ?? null })}
          >
            <span aria-hidden="true">{m.emoji}</span>
          </button>
        ))}
      </div>

      {mood && (
        <div className="mt-3">
          {(mood.tags.length > 0 || mood.note) && (
            <p className="text-sm text-ink-soft">
              {mood.tags.join(', ')}
              {mood.tags.length > 0 && mood.note ? ' · ' : ''}
              {mood.note}
            </p>
          )}
          <button type="button" className="link-action" onClick={() => setOpen(true)}>
            {mood.tags.length > 0 || mood.note ? 'Edit tags and note' : 'Add tags and a note'}
          </button>
        </div>
      )}

      {mood && <MoodSheet open={open} onClose={() => setOpen(false)} mood={mood} actions={actions} />}
    </section>
  )
}

function MoodSheet({ open, onClose, mood, actions }: { open: boolean; onClose: () => void; mood: MoodEntry; actions: Actions }) {
  const [tags, setTags] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setTags(mood.tags)
    setNote(mood.note ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const toggle = (t: string) => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const ok = await actions.setMood({ mood: mood.mood, tags, note: note.trim() || null })
    setBusy(false)
    if (ok) onClose()
  }

  async function remove() {
    setBusy(true)
    const ok = await actions.clearMood()
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title="Tags and note">
      <form onSubmit={(e) => void submit(e)}>
        <fieldset>
          <legend className="field-label">What fits today?</legend>
          <div className="flex flex-wrap gap-2">
            {MOOD_TAGS.map((t) => (
              <button key={t} type="button" className="chip" aria-pressed={tags.includes(t)} onClick={() => toggle(t)}>
                {t}
              </button>
            ))}
          </div>
        </fieldset>

        <label htmlFor="mood-note" className="field-label mt-5">
          A note for today (optional)
        </label>
        <textarea
          id="mood-note"
          rows={3}
          maxLength={NOTE_MAX}
          className="field-input !py-3"
          placeholder="Something good, something hard, or anything you want to remember"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <p className="field-hint text-right tabular-nums">
          {note.length}/{NOTE_MAX}
        </p>

        <button type="submit" className="btn-primary mt-3 w-full" disabled={busy}>
          {busy ? 'Saving' : 'Save'}
        </button>
        <button type="button" className="link-action mt-2 w-full text-center" onClick={() => void remove()} disabled={busy}>
          Remove today's mood
        </button>
      </form>
    </Sheet>
  )
}
