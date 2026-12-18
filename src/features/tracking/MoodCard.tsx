import { useEffect, useState, type FormEvent } from 'react'
import { Sheet } from '@/components/Sheet'
import { hapticTap } from '@/lib/haptics'
import { MOODS, MOOD_TAGS } from '@/lib/metrics'
import type { Actions, MoodEntry } from '@/features/tracking/api'

const NOTE_MAX = 280

export function MoodCard({ mood, actions }: { mood: MoodEntry | null; actions: Actions }) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const current = MOODS.find((m) => m.value === mood?.mood)

  // Compact 1-line strip once today's mood is logged (tap to expand or add note)
  if (mood && current && !expanded) {
    return (
      <section className="card !py-3.5" aria-labelledby="mood-heading">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              hapticTap()
              setExpanded(true)
            }}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-heart-soft text-lg" aria-hidden="true">
              {current.emoji}
            </span>
            <div className="min-w-0">
              <h2 id="mood-heading" className="text-base font-bold leading-tight">
                Mood · {current.label}
              </h2>
              {(mood.tags.length > 0 || mood.note) && (
                <p className="truncate text-xs text-ink-mute">
                  {mood.tags.join(', ')}
                  {mood.tags.length > 0 && mood.note ? ' · ' : ''}
                  {mood.note}
                </p>
              )}
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              hapticTap()
              setOpen(true)
            }}
            className="shrink-0 rounded-full bg-chalk px-3 py-1.5 text-xs font-semibold text-ink-soft transition active:scale-95"
          >
            {mood.tags.length > 0 || mood.note ? 'Edit' : '+ Note'}
          </button>
        </div>

        <MoodSheet open={open} onClose={() => setOpen(false)} mood={mood} actions={actions} />
      </section>
    )
  }

  return (
    <section className="card" aria-labelledby="mood-heading">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 id="mood-heading" className="text-xl font-bold">
            Mood
          </h2>
          {mood && (
            <button type="button" onClick={() => setExpanded(false)} className="rounded-full bg-chalk px-2.5 py-0.5 text-xs font-semibold text-ink-mute">
              Hide
            </button>
          )}
        </div>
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
            onClick={() => {
              hapticTap()
              void actions.setMood({ mood: m.value, tags: mood?.tags ?? [], note: mood?.note ?? null })
            }}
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
          <button
            type="button"
            className="link-action"
            onClick={() => {
              hapticTap()
              setOpen(true)
            }}
          >
            {mood.tags.length > 0 || mood.note ? 'Edit tags & note' : '+ Add tags or note'}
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

  const toggle = (t: string) => {
    hapticTap()
    setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]))
  }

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
          placeholder="Anything worth remembering today"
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