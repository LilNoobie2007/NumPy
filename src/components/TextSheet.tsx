import { useEffect, useState, type FormEvent } from 'react'
import { Sheet } from '@/components/Sheet'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  label: string
  placeholder?: string
  maxLength: number
  initial?: string
  /** allow saving with nothing typed */
  allowEmpty?: boolean
  onSave: (text: string) => Promise<boolean>
}

/** A sheet with one short text field. Closes itself after a successful save. */
export function TextSheet({ open, onClose, title, label, placeholder, maxLength, initial = '', allowEmpty, onSave }: Props) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setText(initial)
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const value = text.trim()
    if (!value && !allowEmpty) {
      setError('Type something first')
      return
    }
    setBusy(true)
    const ok = await onSave(value)
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <label htmlFor="text-sheet-input" className="field-label">
          {label}
        </label>
        <input
          id="text-sheet-input"
          type="text"
          autoComplete="off"
          autoFocus
          maxLength={maxLength}
          placeholder={placeholder}
          className="field-input"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setError(null)
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'text-sheet-error' : undefined}
        />
        <div className="flex justify-between">
          {error ? (
            <p id="text-sheet-error" role="alert" className="field-error">
              {error}
            </p>
          ) : (
            <span />
          )}
          <p className="field-hint tabular-nums">
            {text.length}/{maxLength}
          </p>
        </div>
        <button type="submit" className="btn-primary mt-4 w-full" disabled={busy}>
          {busy ? 'Saving' : 'Save'}
        </button>
      </form>
    </Sheet>
  )
}
