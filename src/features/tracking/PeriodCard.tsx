import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Sheet } from '@/components/Sheet'
import { useToast } from '@/components/Toast'
import { addDaysISO, daysBetween, formatShort, todayISO } from '@/lib/dates'
import { FLOWS, PERIOD_SYMPTOMS, type Flow } from '@/lib/metrics'
import { currentCyclePhase, cycleStats, ovulationForRange } from '@/lib/periodPrediction'
import type { Actions, PeriodRow } from '@/features/tracking/api'

const MAX_BACKDATE_DAYS = 60
const MAX_PAST_DAYS = 365

function overlapsAny(start: string, end: string, periods: readonly PeriodRow[], ignoreId?: string): PeriodRow | undefined {
  const today = todayISO()
  return periods.find((p) => {
    if (p.id === ignoreId) return false
    const pEnd = p.end_date ?? today
    return start <= pEnd && end >= p.start_date
  })
}

export function PeriodCard({
  periods,
  actions,
  prediction,
  openPastSignal = 0,
  adaptiveNote = null,
}: {
  periods: PeriodRow[]
  actions: Actions
  prediction?: string | null
  /** Incrementing counter that opens the "Log past period" sheet immediately. */
  openPastSignal?: number
  /** Shown when cycle-aware recovery targets are active today. */
  adaptiveNote?: string | null
}) {
  const today = todayISO()
  const [sheet, setSheet] = useState<'start' | 'edit' | 'past' | 'history' | null>(null)
  const [editingRow, setEditingRow] = useState<PeriodRow | null>(null)
  const [ending, setEnding] = useState(false)

  useEffect(() => {
    if (openPastSignal > 0) setSheet('past')
  }, [openPastSignal])

  const active = periods.find((p) => !p.end_date)
  const lastEnded = periods.find((p) => p.end_date)
  const dayNumber = active ? daysBetween(active.start_date, today) + 1 : 0
  const minStart = lastEnded?.end_date ? addDaysISO(lastEnded.end_date, 1) : '2000-01-01'

  const stats = useMemo(() => cycleStats(periods), [periods])
  const ovu = useMemo(() => ovulationForRange(periods, today, addDaysISO(today, 90), today), [periods, today])
  const phase = useMemo(() => currentCyclePhase(periods, today), [periods, today])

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
          Period &amp; cycle
        </h2>
        <p className="text-sm text-ink-mute">{active ? `Day ${dayNumber}` : phase ? `Cycle day ${phase.cycleDay}` : 'Not in progress'}</p>
      </div>

      {/* Current phase pill + warm 1-line care tip */}
      {phase && (
        <div className="mt-2.5 rounded-2xl bg-chalk/75 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${phase.badgeClass}`}>{phase.label}</span>
            {adaptiveNote && (
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                Recovery targets on
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-ink-soft">{adaptiveNote ?? phase.tip}</p>
        </div>
      )}

      {/* Compact cycle + ovulation summary pills */}
      {(stats.avgCycle || stats.avgPeriod || ovu.next) && (
        <ul className="mt-2.5 flex flex-wrap gap-1.5 text-xs font-semibold">
          {stats.avgCycle && (
            <li className="rounded-full bg-chalk px-3 py-1 text-ink-soft">Avg cycle: {stats.avgCycle}d</li>
          )}
          {stats.avgPeriod && (
            <li className="rounded-full bg-chalk px-3 py-1 text-ink-soft">Period: {stats.avgPeriod}d</li>
          )}
          {ovu.next && (
            <li className="rounded-full bg-emerald-500/15 px-3 py-1 text-emerald-700 dark:text-emerald-300">
              Ovulation {formatShort(ovu.next.date)} ({ovu.next.estimated ? 'est.' : 'logged'})
            </li>
          )}
        </ul>
      )}

      {active ? (
        <>
          <p className="mt-2.5 text-sm text-ink-soft">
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
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="link-action flex-1"
                onClick={() => {
                  setEditingRow(active)
                  setSheet('edit')
                }}
              >
                Edit details
              </button>
              <button type="button" className="link-action flex-1" onClick={() => setSheet('past')}>
                Log past period
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2.5 text-sm text-ink-soft">
            {lastEnded ? `Last period started ${formatShort(lastEnded.start_date)}.` : 'Add your past periods to unlock smart cycle & ovulation predictions.'}
          </p>
          {prediction && <p className="mt-1 text-sm font-semibold text-ink">{prediction}</p>}
          <div className="mt-4 grid gap-2">
            <button type="button" className="btn-ink w-full !min-h-[48px]" onClick={() => setSheet('start')}>
              Period started
            </button>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="link-action flex-1" onClick={() => setSheet('past')}>
                Log past period
              </button>
              {periods.length > 0 && (
                <button type="button" className="link-action flex-1" onClick={() => setSheet('history')}>
                  Past cycles ({periods.length})
                </button>
              )}
            </div>
          </div>
        </>
      )}

      <PeriodSheet
        open={sheet === 'start' || sheet === 'edit'}
        mode={sheet === 'edit' ? 'edit' : 'start'}
        onClose={() => {
          setSheet(null)
          setEditingRow(null)
        }}
        target={editingRow ?? active}
        minStart={minStart}
        lastEnd={lastEnded?.end_date ?? null}
        actions={actions}
      />

      <PastPeriodSheet
        open={sheet === 'past'}
        onClose={() => setSheet(null)}
        periods={periods}
        actions={actions}
      />

      <HistorySheet
        open={sheet === 'history'}
        onClose={() => setSheet(null)}
        periods={periods}
        onEdit={(row) => {
          setEditingRow(row)
          setSheet('edit')
        }}
        onAddPast={() => setSheet('past')}
        actions={actions}
      />
    </section>
  )
}

interface SheetProps {
  open: boolean
  mode: 'start' | 'edit'
  onClose: () => void
  target: PeriodRow | undefined
  minStart: string
  lastEnd: string | null
  actions: Actions
}

function PeriodSheet({ open, mode, onClose, target, minStart, lastEnd, actions }: SheetProps) {
  const today = todayISO()
  const [start, setStart] = useState(today)
  const [ovulationDate, setOvulationDate] = useState('')
  const [flow, setFlow] = useState<Flow | null>(null)
  const [symptoms, setSymptoms] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (mode === 'edit' && target) {
      setStart(target.start_date)
      setOvulationDate(target.ovulation_date ?? '')
      setFlow(target.flow)
      setSymptoms(target.symptoms)
    } else {
      setStart(todayISO())
      setOvulationDate('')
      setFlow(null)
      setSymptoms([])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, target?.id])

  const toggle = (s: string) => setSymptoms((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setError(null)

    const refStart = mode === 'edit' && target ? target.start_date : start
    if (mode === 'start') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return setError('Pick the day it started')
      if (start > today) return setError("That day hasn't happened yet")
      if (daysBetween(start, today) > MAX_BACKDATE_DAYS) return setError('Use "Log past period" for dates older than 60 days')
      if (start < minStart) {
        return setError(lastEnd ? `That overlaps your last period, which ended on ${formatShort(lastEnd)}` : 'Pick a later date')
      }
    }

    if (ovulationDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ovulationDate)) return setError('Pick a valid ovulation date')
      const offset = daysBetween(refStart, ovulationDate)
      if (offset < 0 || offset > 45) return setError('Ovulation date should be within 45 days after period start')
    }

    setBusy(true)
    const ok =
      mode === 'edit' && target
        ? await actions.updatePeriod(target.id, { flow, symptoms, ovulationDate: ovulationDate || null })
        : await actions.startPeriod({ start, flow, symptoms, ovulationDate: ovulationDate || null })
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={mode === 'edit' ? 'Edit cycle details' : 'Period started'}>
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
            />
          </div>
        )}

        <div className={mode === 'start' ? 'mt-4' : ''}>
          <label htmlFor="period-ovu" className="field-label">
            Ovulation date <span className="font-normal text-ink-mute">(optional)</span>
          </label>
          <input
            id="period-ovu"
            type="date"
            className="field-input"
            value={ovulationDate}
            min={mode === 'edit' && target ? target.start_date : start}
            max={addDaysISO(mode === 'edit' && target ? target.start_date : start, 45)}
            onChange={(e) => {
              setOvulationDate(e.target.value)
              setError(null)
            }}
          />
          <p className="field-hint">Leave empty to auto-estimate from your cycle.</p>
        </div>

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

        {error && (
          <p role="alert" className="field-error mt-4">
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

function PastPeriodSheet({
  open,
  onClose,
  periods,
  actions,
}: {
  open: boolean
  onClose: () => void
  periods: PeriodRow[]
  actions: Actions
}) {
  const toast = useToast()
  const today = todayISO()
  const earliest = addDaysISO(today, -MAX_PAST_DAYS)

  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [ovulationDate, setOvulationDate] = useState('')
  const [flow, setFlow] = useState<Flow | null>(null)
  const [symptoms, setSymptoms] = useState<string[]>([])
  const [addedCount, setAddedCount] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setStart('')
    setEnd('')
    setOvulationDate('')
    setFlow(null)
    setSymptoms([])
    setAddedCount(0)
    setError(null)
  }, [open])

  const toggle = (s: string) => setSymptoms((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))

  function onStartChange(nextStart: string) {
    setStart(nextStart)
    setError(null)
    if (nextStart && !end) {
      const suggestedEnd = addDaysISO(nextStart, 4)
      setEnd(suggestedEnd <= today ? suggestedEnd : today)
    }
  }

  async function save(addAnother: boolean) {
    if (busy) return
    setError(null)

    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return setError('Pick the first day of that period')
    if (start > today) return setError("That date hasn't happened yet")
    if (daysBetween(start, today) > MAX_PAST_DAYS) return setError('You can log past periods up to 12 months back')

    const finalEnd = end || start
    if (!/^\d{4}-\d{2}-\d{2}$/.test(finalEnd)) return setError('Pick a valid end date')
    if (finalEnd < start) return setError('End date must be on or after the start date')
    if (finalEnd > today) return setError("End date can't be in the future")
    if (daysBetween(start, finalEnd) > 14) return setError('A logged period can be at most 15 days long')

    const clash = overlapsAny(start, finalEnd, periods)
    if (clash) {
      return setError(`Overlaps your period starting ${formatShort(clash.start_date)}`)
    }

    if (ovulationDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ovulationDate)) return setError('Pick a valid ovulation date')
      const offset = daysBetween(start, ovulationDate)
      if (offset < 0 || offset > 45) return setError('Ovulation date should be within 45 days after period start')
    }

    setBusy(true)
    const ok = await actions.logPastPeriod({
      start,
      end: finalEnd,
      ovulationDate: ovulationDate || null,
      flow,
      symptoms,
    })
    setBusy(false)

    if (!ok) return
    if (addAnother) {
      setAddedCount((c) => c + 1)
      setStart('')
      setEnd('')
      setOvulationDate('')
      setFlow(null)
      setSymptoms([])
      toast.show('Past period saved! Add another one below.')
    } else {
      toast.show('Past period saved.')
      onClose()
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Log a past period">
      <div className="space-y-4">
        <p className="text-sm text-ink-soft">
          Add periods from the last 12 months. 3+ cycles unlock accurate predictions right away.
        </p>

        {addedCount > 0 && (
          <p className="rounded-2xl bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {addedCount} {addedCount === 1 ? 'cycle' : 'cycles'} added this session — keep going or tap Done.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="past-start" className="field-label">
              Start date
            </label>
            <input
              id="past-start"
              type="date"
              className="field-input"
              value={start}
              min={earliest}
              max={today}
              onChange={(e) => onStartChange(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="past-end" className="field-label">
              End date
            </label>
            <input
              id="past-end"
              type="date"
              className="field-input"
              value={end}
              min={start || earliest}
              max={start ? (addDaysISO(start, 14) < today ? addDaysISO(start, 14) : today) : today}
              onChange={(e) => {
                setEnd(e.target.value)
                setError(null)
              }}
            />
          </div>
        </div>

        <div>
          <label htmlFor="past-ovu" className="field-label">
            Ovulation date <span className="font-normal text-ink-mute">(optional)</span>
          </label>
          <input
            id="past-ovu"
            type="date"
            className="field-input"
            value={ovulationDate}
            min={start || earliest}
            max={start ? addDaysISO(start, 45) : today}
            onChange={(e) => {
              setOvulationDate(e.target.value)
              setError(null)
            }}
          />
          <p className="field-hint">Leave blank to estimate automatically.</p>
        </div>

        <fieldset>
          <legend className="field-label">
            Flow <span className="font-normal text-ink-mute">(optional)</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {FLOWS.map((f) => (
              <button key={f} type="button" className="chip" aria-pressed={flow === f} onClick={() => setFlow(flow === f ? null : f)}>
                {f}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="field-label">
            Symptoms <span className="font-normal text-ink-mute">(optional)</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {PERIOD_SYMPTOMS.map((s) => (
              <button key={s} type="button" className="chip" aria-pressed={symptoms.includes(s)} onClick={() => toggle(s)}>
                {s}
              </button>
            ))}
          </div>
        </fieldset>

        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}

        <div className="grid gap-2 pt-1">
          <button type="button" className="btn-primary w-full" disabled={busy} onClick={() => void save(false)}>
            {busy ? 'Saving' : 'Save & done'}
          </button>
          <button type="button" className="btn-quiet w-full" disabled={busy} onClick={() => void save(true)}>
            Save &amp; add another
          </button>
        </div>
      </div>
    </Sheet>
  )
}

function HistorySheet({
  open,
  onClose,
  periods,
  onEdit,
  onAddPast,
  actions,
}: {
  open: boolean
  onClose: () => void
  periods: PeriodRow[]
  onEdit: (row: PeriodRow) => void
  onAddPast: () => void
  actions: Actions
}) {
  const [removing, setRemoving] = useState<string | null>(null)

  async function remove(id: string) {
    setRemoving(id)
    await actions.deletePeriod(id)
    setRemoving(null)
  }

  return (
    <Sheet open={open} onClose={onClose} title="Logged cycles">
      <div className="space-y-3">
        {periods.length === 0 ? (
          <p className="text-sm text-ink-soft">No cycles logged yet.</p>
        ) : (
          <ul className="divide-y divide-ink/10">
            {periods.map((p) => {
              const days = p.end_date ? daysBetween(p.start_date, p.end_date) + 1 : null
              return (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">
                      {formatShort(p.start_date)} – {p.end_date ? formatShort(p.end_date) : 'Ongoing'}
                      {days ? ` (${days}d)` : ''}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-mute">
                      {p.ovulation_date ? `Ovulation ${formatShort(p.ovulation_date)} · ` : ''}
                      {p.flow ? `${p.flow} flow` : 'No flow set'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button type="button" className="link-action !min-h-[34px] !px-3 !text-xs" onClick={() => onEdit(p)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={removing === p.id}
                      className="link-action !min-h-[34px] !border-heart-dark/30 !px-3 !text-xs !text-heart-dark"
                      onClick={() => void remove(p.id)}
                    >
                      {removing === p.id ? '…' : 'Delete'}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <button type="button" className="btn-quiet w-full" onClick={onAddPast}>
          + Log another past period
        </button>
      </div>
    </Sheet>
  )
}