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
      <h2 id="more-heading" className="text-xl font-bold">
        More about your day
      </h2>
      <p className="mt-1 text-sm text-ink-soft">Sleep, workouts, energy, habits, body measurements and vitals.</p>

      {logged.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {logged.map((m) => (
            <li key={m.key} className="rounded-full bg-chalk px-3 py-1.5 text-sm font-medium">
              {describeWellness(m, wellness[m.key])}
            </li>
          ))}
        </ul>
      )}

      <button type="button" className="btn-quiet mt-4 w-full !min-h-[48px]" onClick={() => setOpen(true)}>
        {logged.length > 0 ? 'Edit' : 'Add details'}
      </button>

      <MoreSheet open={open} onClose={() => setOpen(false)} wellness={wellness} actions={actions} />
    </section>
  )
}

function MoreSheet({ open, onClose, wellness, actions }: { open: boolean; onClose: () => void; wellness: Record<string, number>; actions: Actions }) {
  const [vals, setVals] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setVals(Object.fromEntries(Object.entries(wellness).map(([k, v]) => [k, String(v)])))
    setErrors({})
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

  return (
    <Sheet open={open} onClose={onClose} title="More about your day">
      <form onSubmit={(e) => void submit(e)} noValidate>
        <p className="mb-4 text-sm text-ink-soft">Fill in only what you want to track. Empty fields are not saved.</p>

        {WELLNESS_GROUPS.map((group) => (
          <fieldset key={group} className="mb-6">
            <legend className="mb-3 text-lg font-bold">{group}</legend>
            <div className="space-y-4">
              {WELLNESS.filter((m) => m.group === group).map((m) => {
                const id = `wellness-${m.key}`
                const error = errors[m.key]
                const value = vals[m.key] ?? ''

                if (m.kind === 'toggle') {
                  return (
                    <label key={m.key} htmlFor={id} className="flex cursor-pointer items-center gap-3 rounded-2xl bg-surface p-4">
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
                        {m.label} <span className="font-normal text-ink-mute">(1 is lowest, 5 is highest)</span>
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
            </div>
          </fieldset>
        ))}

        {Object.keys(errors).length > 0 && (
          <p role="alert" className="field-error mb-3">
            Fix the highlighted fields to save.
          </p>
        )}
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? 'Saving' : 'Save'}
        </button>
      </form>
    </Sheet>
  )
}
