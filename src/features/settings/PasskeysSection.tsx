import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/Toast'
import { formatShort, todayISO } from '@/lib/dates'
import { hapticSuccess, hapticTap } from '@/lib/haptics'
import {
  deletePasskey,
  friendlyPasskeyError,
  isPasskeySupported,
  listPasskeys,
  registerPasskey,
  type PasskeyItem,
} from '@/lib/passkeys'

function defaultDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'My device'
  const ua = navigator.userAgent
  if (/iPhone/i.test(ua)) return 'iPhone'
  if (/iPad/i.test(ua)) return 'iPad'
  if (/Android/i.test(ua)) return 'Android phone'
  if (/Windows/i.test(ua)) return 'Windows PC'
  if (/Mac/i.test(ua)) return 'Mac'
  return 'My device'
}

export function PasskeysSection() {
  const qc = useQueryClient()
  const toast = useToast()
  const supported = isPasskeySupported()

  const [label, setLabel] = useState(defaultDeviceLabel)
  const [busy, setBusy] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const passkeys = useQuery({
    queryKey: ['passkeys'],
    enabled: supported,
    queryFn: listPasskeys,
  })

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    hapticTap()
    setBusy(true)
    setError(null)
    try {
      await registerPasskey(label)
      await qc.invalidateQueries({ queryKey: ['passkeys'] })
      hapticSuccess()
      toast.show('Passkey added! You can now sign in with biometrics.')
    } catch (err) {
      setError(friendlyPasskeyError(err))
    } finally {
      setBusy(false)
    }
  }

  async function onRemove(item: PasskeyItem) {
    if (removingId) return
    hapticTap()
    setRemovingId(item.id)
    setError(null)
    try {
      await deletePasskey(item.id)
      await qc.invalidateQueries({ queryKey: ['passkeys'] })
      toast.show('Passkey removed.')
    } catch (err) {
      setError(friendlyPasskeyError(err))
    } finally {
      setRemovingId(null)
    }
  }

  if (!supported) {
    return (
      <section className="card">
        <h2 className="text-lg font-bold">Passkeys unavailable</h2>
        <p className="mt-1 text-sm text-ink-soft">
          This browser doesn't support biometric passkeys yet. Email sign-in codes still work everywhere.
        </p>
      </section>
    )
  }

  const list = passkeys.data ?? []

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <div>
          <h2 className="text-lg font-bold">Face ID &amp; Fingerprint</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Sign in with one tap using your phone's lock screen — no 6-digit email code needed.
          </p>
        </div>

        <form onSubmit={(e) => void onAdd(e)} className="space-y-3 pt-1">
          <div>
            <label htmlFor="passkey-name" className="field-label">
              Device name
            </label>
            <input
              id="passkey-name"
              type="text"
              maxLength={40}
              className="field-input"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Android phone"
            />
          </div>

          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}

          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Waiting for biometric…' : 'Add passkey for this device'}
          </button>
        </form>
      </section>

      <section className="card">
        <h2 className="text-lg font-bold">Saved passkeys</h2>
        {passkeys.isLoading ? (
          <p className="mt-2 text-sm text-ink-mute">Loading…</p>
        ) : list.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">No passkeys saved yet. Email OTP stays active as your backup.</p>
        ) : (
          <ul className="mt-2 divide-y divide-ink/10">
            {list.map((pk) => (
              <li key={pk.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{pk.friendly_name || 'Saved device'}</p>
                  <p className="text-xs text-ink-mute">
                    Added {formatShort(todayISO(new Date(pk.created_at)))}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={removingId === pk.id}
                  onClick={() => void onRemove(pk)}
                  className="link-action !min-h-[34px] !border-heart-dark/30 !px-3 !text-xs !text-heart-dark"
                >
                  {removingId === pk.id ? '…' : 'Remove'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}