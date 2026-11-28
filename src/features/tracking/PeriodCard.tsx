import { useEffect, useState, type FormEvent } from 'react'
import { Sheet } from '@/components/Sheet'
import { addDaysISO, daysBetween, formatShort, todayISO } from '@/lib/dates'
import { FLOWS, PERIOD_SYMPTOMS, type Flow } from '@/lib/metrics'
import type { Actions, PeriodRow } from '@/features/tracking/api'

const MAX_BACKDATE_DAYS = 60

export function PeriodCard({ periods, actions, prediction }: { periods: PeriodRow[]; actions: Actions; prediction?: string | null }) {
  const today = todayISO()
  const [sheet, setSheet] = useState<'start' | 'edit' | null>(null)
  const [ending, setEnding] = useState(false)

  const active = periods.find((p) => !p.end_date)
  const lastEnded = periods.find((p) => p.end_date)
  const dayNumber = active ? daysBetween(active.start_date, today) + 1 : 0
  const minStart = lastEnded?.end_date ? addDaysISO(lastEnded.end_date, 1) : '2000-01-01'

  async function endNow() {
    if (!active || ending) return
    setEnding(true)
    await actions.endPeriod(active.id, active.start_date)
    setEnding(false)
  }

  return (
    <section className="card" aria-labelledby="period-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="period-heading" className="text-xl font-bold">
          Period
        </h2>
        <p className="text-sm text-ink-mute">{active ? `Day ${dayNumber}` : 'Not in progress'}</p>
      </div>

      {active ? (
        <>
          <p className="mt-2 text-sm text-ink-soft">
            Started {formatShort(active.start_date)}
            {active.flow ? ` · ${active.flow} flow` : ''}
            {active.symptoms.length > 0 ? ` · ${active.symptoms.join(', ')}` : ''}
          </p>
          {dayNumber > 15 && (
            <p className="field-hint">This one has been open a while. End it to keep your history tidy.</p>
          )}
          <div className="mt-4 grid gap-2">
            <button type="button" className="btn-ink !min-h-[48px]" onClick={() => void endNow()} disabled={ending}>
              {ending ? 'Saving' : 'Period ended today'}
            </button>
            <button type="button" className="link-action" onClick={() => setSheet('edit')}>
              Edit flow and symptoms
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-ink-soft">
            {lastEnded ? `Last period started ${formatShort(lastEnded.start_date)}.` : 'No periods logged yet.'}
          </p>
          {prediction && <p className="mt-1 text-sm font-semibold text-ink">{prediction}</p>}
          <button type="button" className="btn-ink mt-4 w-full !min-h-[48px]" onClick={() => setSheet('start')}>
            Period started
          </button>
        </>
      )}

      <PeriodSheet
        open={sheet !== null}
        mode={sheet ?? 'start'}
        onClose={() => setSheet(null)}
        active={active}
        minStart={minStart}
        lastEnd={lastEnded?.end_date ?? null}
        actions={actions}
      />
    </section>
  )
}

interface SheetProps {
  open: boolean
  mode: 'start' | 'edit'
  onClose: () => void
  active: PeriodRow | undefined
  minStart: string
  lastEnd: string | null
  actions: Actions
}

function PeriodSheet({ open, mode, onClose, active, minStart, lastEnd, actions }: SheetProps) {
  const today = todayISO()
  const [start, setStart] = useState(today)
  const [flow, setFlow] = useState<Flow | null>(null)
  const [symptoms, setSymptoms] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (mode === 'edit' && active) {
      setStart(active.start_date)
      setFlow(active.flow)
      setSymptoms(active.symptoms)
    } else {
      setStart(todayISO())
      setFlow(null)
      setSymptoms([])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode])

  const toggle = (s: string) => setSymptoms((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setError(null)

    if (mode === 'start') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return setError('Pick the day it started')
      if (start > today) return setError("That day hasn't happened yet")
      if (daysBetween(start, today) > MAX_BACKDATE_DAYS) return setError('Pick a day within the last 60 days')
      if (start < minStart) {
        return setError(lastEnd ? `That overlaps your last period, which ended on ${formatShort(lastEnd)}` : 'Pick a later date')
      }
    }

    setBusy(true)
    const ok =
      mode === 'edit' && active
        ? await actions.updatePeriod(active.id, { flow, symptoms })
        : await actions.startPeriod({ start, flow, symptoms })
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={mode === 'edit' ? 'Flow and symptoms' : 'Period started'}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        {mode === 'start' && (
          <div>
            <label htmlFor="period-start" className="field-label">
              First day
            </label>
            <input
              id="period-start"
              type="date"
              className="field-input"
              value={start}
              min={minStart}
              max={today}
              onChange={(e) => {
                setStart(e.target.value)
                setError(null)
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'period-error' : undefined}
            />
            {error && (
              <p id="period-error" role="alert" className="field-error">
                {error}
              </p>
            )}
          </div>
        )}

        <fieldset className="mt-5">
          <legend className="field-label">Flow</legend>
          <div className="flex flex-wrap gap-2">
            {FLOWS.map((f) => (
              <button key={f} type="button" className="chip" aria-pressed={flow === f} onClick={() => setFlow(flow === f ? null : f)}>
                {f}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-5">
          <legend className="field-label">Symptoms</legend>
          <div className="flex flex-wrap gap-2">
            {PERIOD_SYMPTOMS.map((s) => (
              <button key={s} type="button" className="chip" aria-pressed={symptoms.includes(s)} onClick={() => toggle(s)}>
                {s}
              </button>
            ))}
          </div>
        </fieldset>

        {mode === 'edit' && error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}

        <button type="submit" className="btn-primary mt-6 w-full" disabled={busy}>
          {busy ? 'Saving' : 'Save'}
        </button>
      </form>
    </Sheet>
  )
}
