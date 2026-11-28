import { useEffect, useState, type FormEvent } from 'react'
import { Sheet } from '@/components/Sheet'
import { parseNumber } from '@/lib/validate'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  label: string
  /** finishes "Enter ...", for example "your weight in kg" */
  what: string
  unit?: string
  min: number
  max: number
  integer?: boolean
  initial?: number | null
  placeholder?: string
  hint?: string
  onSave: (value: number) => Promise<boolean>
}

/** A sheet with one number field. Closes itself after a successful save. */
export function NumberSheet({ open, onClose, title, label, what, unit, min, max, integer, initial, placeholder, hint, onSave }: Props) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Reset only when the sheet opens, so a background refresh can't overwrite what someone is typing.
  useEffect(() => {
    if (!open) return
    setText(initial === null || initial === undefined ? '' : String(initial))
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const r = parseNumber(text, { what, min, max, integer })
    if (!r.ok) {
      setError(r.error)
      return
    }
    setBusy(true)
    const ok = await onSave(r.value)
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <label htmlFor="number-sheet-input" className="field-label">
          {label}
        </label>
        <div className="relative">
          <input
            id="number-sheet-input"
            type="text"
            inputMode={integer ? 'numeric' : 'decimal'}
            autoComplete="off"
            autoFocus
            placeholder={placeholder}
            className={`field-input ${unit ? 'pr-16' : ''}`}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setError(null)
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'number-sheet-error' : hint ? 'number-sheet-hint' : undefined}
          />
          {unit && (
            <span className="pointer-events-none absolute inset-y-0 right-4 grid place-items-center text-sm font-semibold text-ink-mute">{unit}</span>
          )}
        </div>
        {error ? (
          <p id="number-sheet-error" role="alert" className="field-error">
            {error}
          </p>
        ) : (
          hint && (
            <p id="number-sheet-hint" className="field-hint">
              {hint}
            </p>
          )
        )}
        <button type="submit" className="btn-primary mt-5 w-full" disabled={busy}>
          {busy ? 'Saving' : 'Save'}
        </button>
      </form>
    </Sheet>
  )
}
