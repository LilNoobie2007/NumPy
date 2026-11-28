import { useState, type FormEvent } from 'react'
import { useToast } from '@/components/Toast'
import { checkCode, formatCodeInput, formatRemaining } from '@/lib/partner'
import { useNow } from '@/lib/useNow'
import { useInviteCode, usePartnerActions } from '@/features/partner/api'

/** Create a code and send it to your partner. */
export function ShareCodeCard() {
  const invite = useInviteCode()
  const actions = usePartnerActions()
  const toast = useToast()
  const now = useNow(10_000)
  const [busy, setBusy] = useState(false)

  const code = invite.data
  const remaining = code ? code.expiresAt - now : 0
  const live = code !== null && code !== undefined && remaining > 0

  async function create() {
    setBusy(true)
    await actions.createCode()
    setBusy(false)
  }

  async function cancel() {
    setBusy(true)
    await actions.revokeCode()
    setBusy(false)
  }

  async function share() {
    if (!code || !live) return
    const text = `Join me on NumPy. Open the app, go to Partner, and enter my code ${code.code}. It works for the next ${formatRemaining(remaining)}.\n${window.location.origin}`
    try {
      if (navigator.share) {
        await navigator.share({ text })
        return
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return // they closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(text)
      toast.show('Copied. Paste it into a message.')
    } catch {
      toast.show("Couldn't copy. Read the code out to your partner instead.", 'error')
    }
  }

  return (
    <section className="card" aria-labelledby="share-code-heading">
      <h2 id="share-code-heading" className="text-xl font-bold">
        Share your code
      </h2>

      {live && code ? (
        <>
          <p className="mt-3 text-center font-display text-5xl font-extrabold tracking-[0.12em] tabular-nums">
            <span aria-hidden="true">{code.code}</span>
            <span className="sr-only">Your code is {code.code.replace('-', '').split('').join(' ')}</span>
          </p>
          <p className="mt-2 text-center text-sm text-ink-soft">
            Works once. Expires in <span className="font-semibold text-ink">{formatRemaining(remaining)}</span>.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className="btn-ink !min-h-[48px]" onClick={() => void share()}>
              Send code
            </button>
            <button type="button" className="btn-quiet !min-h-[48px]" onClick={() => void create()} disabled={busy}>
              New code
            </button>
          </div>
          <button type="button" className="link-action mt-1 w-full text-center" onClick={() => void cancel()} disabled={busy}>
            Cancel this code
          </button>
          <p className="field-hint text-center">This page switches over by itself once your partner enters it.</p>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-soft">
            {code ? 'Your last code expired. ' : ''}Make a code and send it to your partner. It works once and lasts 2 hours.
          </p>
          <button type="button" className="btn-primary mt-4 w-full" onClick={() => void create()} disabled={busy}>
            {busy ? 'Making code' : code ? 'Make a new code' : 'Make a code'}
          </button>
        </>
      )}
    </section>
  )
}

/** Enter the code your partner sent you. */
export function EnterCodeCard() {
  const actions = usePartnerActions()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const problem = checkCode(text)
    if (problem) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    const result = await actions.redeem(text)
    setBusy(false)
    if (!result.ok) setError(result.message)
    // On success the Partner screen switches to the linked view by itself.
  }

  return (
    <section className="card" aria-labelledby="enter-code-heading">
      <h2 id="enter-code-heading" className="text-xl font-bold">
        Enter your partner's code
      </h2>
      <form onSubmit={(e) => void submit(e)} noValidate className="mt-3">
        <label htmlFor="partner-code" className="field-label">
          Code
        </label>
        <input
          id="partner-code"
          type="text"
          inputMode="text"
          autoCapitalize="characters"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          placeholder="K7M-4QT"
          maxLength={7}
          className="field-input text-center font-display text-2xl font-bold tracking-[0.2em]"
          value={text}
          onChange={(e) => {
            setText(formatCodeInput(e.target.value))
            setError(null)
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'partner-code-error' : undefined}
        />
        {error && (
          <p id="partner-code-error" role="alert" className="field-error">
            {error}
          </p>
        )}
        <button type="submit" className="btn-ink mt-4 w-full" disabled={busy || text.length < 7}>
          {busy ? 'Linking' : 'Link up'}
        </button>
      </form>
    </section>
  )
}
