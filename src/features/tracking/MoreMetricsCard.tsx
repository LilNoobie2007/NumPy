import { useEffect, useState, type FormEvent } from 'react'
import { Sheet } from '@/components/Sheet'
import { describeWellness, WELLNESS, WELLNESS_GROUPS } from '@/lib/metrics'
import { parseNumber } from '@/lib/validate'
import type { Actions } from '@/features/tracking/api'

export function MoreMetricsCard({ wellness, actions }: { wellness: Record<string, number>; actions: Actions }) {
  const [open, setOpen] = useState(false)
  const logged = WELLNESS.filter((m) => wellness[m.key] !== undefined)

  return (
    <section className="card" aria-labelledby="more-heading">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="more-heading" className="text-xl font-bold">
            More about your day
          </h2>
          <p className="mt-1 text-sm text-ink-soft">Sleep, workouts, energy, habits, body and vitals.</p>
        </div>
        {logged.length > 0 && (
          <span className="shrink-0 rounded-full bg-ink/10 px-2.5 py-1 text-xs font-semibold text-ink">
            {logged.length} logged
          </span>
        )}
      </div>

      {logged.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {logged.map((m) => (
            <li key={m.key} className="rounded-full bg-chalk px-3 py-1 text-xs font-semibold text-ink-soft">
              {describeWellness(m, wellness[m.key])}
            </li>
          ))}
        </ul>
      )}

      <button type="button" className="btn-quiet mt-4 w-full !min-h-[46px]" onClick={() => setOpen(true)}>
        {logged.length > 0 ? 'Edit details' : 'Add details'}
      </button>

      <MoreSheet open={open} onClose={() => setOpen(false)} wellness={wellness} actions={actions} />
    </section>
  )
}

function MoreSheet({ open, onClose, wellness, actions }: { open: boolean; onClose: () => void; wellness: Record<string, number>; actions: Actions }) {
  const [vals, setVals] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [activeGroup, setActiveGroup] = useState<string>(WELLNESS_GROUPS[0])

  useEffect(() => {
    if (!open) return
    setVals(Object.fromEntries(Object.entries(wellness).map(([k, v]) => [k, String(v)])))
    setErrors({})
    setActiveGroup(WELLNESS_GROUPS[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const set = (key: string, value: string) => {
    setVals((v) => ({ ...v, [key]: value }))
    setErrors((e) => {
      if (!e[key]) return e
      const { [key]: _removed, ...rest } = e
      return rest
    })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return

    const nextErrors: Record<string, string> = {}
    const final: Record<string, number | undefined> = {}
    const changes: Record<string, number | null> = {}

    for (const m of WELLNESS) {
      const raw = (vals[m.key] ?? '').trim()
      const before = wellness[m.key]
      if (raw === '') {
        final[m.key] = undefined
        if (before !== undefined) changes[m.key] = null
        continue
      }
      let value: number
      if (m.kind === 'toggle') {
        value = 1
      } else if (m.kind === 'scale') {
        value = Number(raw)
      } else {
        const r = parseNumber(raw, { what: m.label.toLowerCase(), min: m.min, max: m.max, integer: m.integer })
        if (!r.ok) {
          nextErrors[m.key] = r.error
          continue
        }
        value = r.value
      }
      final[m.key] = value
      if (value !== before) changes[m.key] = value
    }

    const sys = final.bp_systolic
    const dia = final.bp_diastolic
    if (sys !== undefined && dia !== undefined && dia >= sys && !nextErrors.bp_diastolic) {
      nextErrors.bp_diastolic = 'The lower number must be less than the upper number'
    }
    if ((sys === undefined) !== (dia === undefined) && !nextErrors.bp_systolic && !nextErrors.bp_diastolic) {
      nextErrors[sys === undefined ? 'bp_systolic' : 'bp_diastolic'] = 'Enter both blood pressure numbers'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      const firstErrKey = Object.keys(nextErrors)[0]
      const errMetric = WELLNESS.find((m) => m.key === firstErrKey)
      if (errMetric) setActiveGroup(errMetric.group)
      return
    }
    if (Object.keys(changes).length === 0) {
      onClose()
      return
    }

    setBusy(true)
    const ok = await actions.saveWellness(changes)
    setBusy(false)
    if (ok) onClose()
  }

  const activeMetrics = WELLNESS.filter((m) => m.group === activeGroup)
  const totalFilled = WELLNESS.filter((m) => (vals[m.key] ?? '').trim() !== '').length

  return (
    <Sheet open={open} onClose={onClose} title="More about your day">
      <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
        <p className="text-sm text-ink-soft">Pick a category and fill only what you want to track.</p>

        {/* Category pill tabs */}
        <div role="tablist" aria-label="Detail categories" className="flex flex-wrap gap-1.5" data-no-swipe>
          {WELLNESS_GROUPS.map((group) => {
            const selected = activeGroup === group
            const groupMetrics = WELLNESS.filter((m) => m.group === group)
            const filledCount = groupMetrics.filter((m) => (vals[m.key] ?? '').trim() !== '').length
            const hasError = groupMetrics.some((m) => Boolean(errors[m.key]))

            return (
              <button
                key={group}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveGroup(group)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.97] ${
                  selected
                    ? 'border-ink bg-ink text-chalk'
                    : hasError
                      ? 'border-heart-dark bg-heart-soft text-heart-dark'
                      : 'border-ink/15 bg-surface text-ink hover:border-ink/40'
                }`}
              >
                <span>{group}</span>
                {hasError ? (
                  <span className="h-2 w-2 rounded-full bg-heart-deep" aria-label="Has error" />
                ) : filledCount > 0 ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                      selected ? 'bg-chalk/20 text-chalk' : 'bg-ink/10 text-ink'
                    }`}
                  >
                    {filledCount}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>

        {/* Active category fields */}
        <fieldset className="space-y-3.5 rounded-2xl border border-ink/10 bg-chalk/60 p-4">
          <legend className="sr-only">{activeGroup}</legend>
          {activeMetrics.map((m) => {
            const id = `wellness-${m.key}`
            const error = errors[m.key]
            const value = vals[m.key] ?? ''

            if (m.kind === 'toggle') {
              return (
                <label key={m.key} htmlFor={id} className="flex cursor-pointer items-center gap-3 rounded-2xl bg-surface p-3.5">
                  <input
                    id={id}
                    type="checkbox"
                    className="h-5 w-5 shrink-0 accent-[#D6204A]"
                    checked={value === '1'}
                    onChange={(e) => set(m.key, e.target.checked ? '1' : '')}
                  />
                  <span className="font-semibold">{m.label}</span>
                </label>
              )
            }

            if (m.kind === 'scale') {
              return (
                <div key={m.key} role="group" aria-labelledby={`${id}-label`}>
                  <p id={`${id}-label`} className="field-label">
                    {m.label} <span className="font-normal text-ink-mute">(1 low – 5 high)</span>
                  </p>
                  <div className="grid grid-cols-5 gap-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className="chip !px-0"
                        aria-pressed={value === String(n)}
                        onClick={() => set(m.key, value === String(n) ? '' : String(n))}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )
            }

            return (
              <div key={m.key}>
                <label htmlFor={id} className="field-label">
                  {m.label}
                  {m.unit ? ` (${m.unit})` : ''}
                </label>
                <input
                  id={id}
                  type="text"
                  inputMode={m.integer ? 'numeric' : 'decimal'}
                  autoComplete="off"
                  className="field-input"
                  value={value}
                  onChange={(e) => set(m.key, e.target.value)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${id}-error` : undefined}
                />
                {error && (
                  <p id={`${id}-error`} role="alert" className="field-error">
                    {error}
                  </p>
                )}
              </div>
            )
          })}
        </fieldset>

        {Object.keys(errors).length > 0 && (
          <p role="alert" className="field-error">
            Fix the highlighted fields to save.
          </p>
        )}

        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? 'Saving' : totalFilled > 0 ? `Save (${totalFilled} filled)` : 'Save'}
        </button>
      </form>
    </Sheet>
  )
}