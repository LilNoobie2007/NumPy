import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/app/AuthProvider'
import { Sheet } from '@/components/Sheet'
import { useToast } from '@/components/Toast'
import { collectExport, dailyCsv, download } from '@/lib/exportData'
import { hapticSuccess, hapticTap } from '@/lib/haptics'
import { clearOfflineData } from '@/lib/offline/store'
import { todayISO } from '@/lib/dates'
import { disablePush } from '@/lib/push'
import { supabase } from '@/lib/supabase'

const CONFIRM_WORD = 'DELETE'

/** Download your data, generate a doctor-ready PDF, or delete your account for good. */
export function DataSection() {
  const { session } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const uid = session?.user.id ?? ''
  const [busy, setBusy] = useState<'json' | 'csv' | 'pdf30' | 'pdf90' | null>(null)
  const [doneKey, setDoneKey] = useState<'pdf30' | 'pdf90' | null>(null)
  const [sheet, setSheet] = useState(false)
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function exportPdf(days: 30 | 90) {
    if (!uid || busy) return
    const key = days === 30 ? 'pdf30' : 'pdf90'
    hapticTap()
    setBusy(key)
    try {
      const { generateDoctorPdf, shareOrDownloadPdf } = await import('@/lib/doctorPdf')
      const { bytes, filename } = await generateDoctorPdf(uid, days)
      const outcome = await shareOrDownloadPdf(bytes, filename)
      hapticSuccess()
      setDoneKey(key)
      window.setTimeout(() => setDoneKey((cur) => (cur === key ? null : cur)), 1600)
      toast.show(outcome === 'shared' ? 'PDF ready to share.' : 'Health report PDF downloaded.')
    } catch {
      toast.show("Couldn't generate your PDF. Check your connection and try again.", 'error')
    } finally {
      setBusy(null)
    }
  }

  async function exportAs(kind: 'json' | 'csv') {
    if (!uid || busy) return
    hapticTap()
    setBusy(kind)
    try {
      const exp = await collectExport(uid)
      const stamp = todayISO()
      if (kind === 'json') download(`numpy-data-${stamp}.json`, 'application/json', JSON.stringify(exp, null, 2))
      else download(`numpy-daily-${stamp}.csv`, 'text/csv', dailyCsv(exp))
      hapticSuccess()
      toast.show('Your download is ready.')
    } catch {
      toast.show("Couldn't prepare your data. Check your connection and try again.", 'error')
    } finally {
      setBusy(null)
    }
  }

  async function deleteAccount() {
    if (typed.trim() !== CONFIRM_WORD || deleting) return
    setDeleting(true)
    setError(null)
    try {
      await disablePush().catch(() => undefined)
      const { error: rpcError } = await supabase.rpc('delete_my_account')
      if (rpcError) throw rpcError
      await clearOfflineData()
      await supabase.auth.signOut({ scope: 'local' })
      qc.clear()
      navigate('/', { replace: true })
    } catch {
      setError("We couldn't delete your account. Check your connection and try again. Nothing was deleted.")
      setDeleting(false)
    }
  }

  function close() {
    if (deleting) return
    setSheet(false)
    setTyped('')
    setError(null)
  }

  return (
    <>
      <section className="card" aria-labelledby="set-pdf">
        <span className="eyebrow">Clinical Summary</span>
        <h2 id="set-pdf" className="mt-1 text-xl font-bold">
          Doctor-ready PDF report
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Clean English-only 2-page summary with your hydration, activity, weight trend, sleep, mood, and cycle log.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            className={`btn-primary ${doneKey === 'pdf30' ? '!bg-emerald-600' : ''}`}
            onClick={() => void exportPdf(30)}
            disabled={busy !== null}
          >
            {busy === 'pdf30' ? 'Building PDF…' : doneKey === 'pdf30' ? '✓ Ready' : 'Last 30 days (PDF)'}
          </button>
          <button
            type="button"
            className={`btn-quiet ${doneKey === 'pdf90' ? '!border-emerald-500 !text-emerald-600 dark:!text-emerald-300' : ''}`}
            onClick={() => void exportPdf(90)}
            disabled={busy !== null}
          >
            {busy === 'pdf90' ? 'Building PDF…' : doneKey === 'pdf90' ? '✓ Ready' : 'Last 90 days (PDF)'}
          </button>
        </div>
        <p className="field-hint">Generated privately on your phone — share directly via WhatsApp, Mail, or Drive.</p>
      </section>

      <section className="card" aria-labelledby="set-data">
        <h2 id="set-data" className="text-xl font-bold">
          Your data
        </h2>
        <p className="mt-1 text-sm text-ink-soft">Your logs, goals and settings are yours. Download a copy any time.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button type="button" className="btn-quiet" onClick={() => void exportAs('json')} disabled={busy !== null}>
            {busy === 'json' ? 'Preparing…' : 'Download all (JSON)'}
          </button>
          <button type="button" className="btn-quiet" onClick={() => void exportAs('csv')} disabled={busy !== null}>
            {busy === 'csv' ? 'Preparing…' : 'Daily table (CSV)'}
          </button>
        </div>
        <p className="field-hint">JSON includes every log and note. CSV formats one row per day for spreadsheets.</p>

        <hr className="my-5 border-ink/10" />

        <h3 className="text-lg font-bold">Delete account</h3>
        <p className="mt-1 text-sm text-ink-soft">Removes your account and everything you logged. This can't be undone.</p>
        <button type="button" className="btn-quiet mt-3 w-full !border-heart-dark !text-heart-dark" onClick={() => setSheet(true)}>
          Delete my account
        </button>
      </section>

      <Sheet open={sheet} onClose={close} title="Delete your account?">
        <div className="space-y-3">
          <p>This permanently deletes:</p>
          <ul className="list-disc space-y-1 pl-5 text-ink-soft">
            <li>your profile, goals and every log you made</li>
            <li>your reminders and notification history</li>
          </ul>
          <p className="text-ink-soft">If you are linked, your partner stays and the link is removed. They keep their own data and no longer see yours.</p>
          <p className="text-ink-soft">Want a copy first? Close this and download your data.</p>
          <div>
            <label htmlFor="delete-confirm" className="field-label">
              Type {CONFIRM_WORD} to confirm
            </label>
            <input
              id="delete-confirm"
              className="field-input"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
          <div className="grid gap-2 pt-1">
            <button
              type="button"
              className="btn-primary w-full"
              disabled={typed.trim() !== CONFIRM_WORD || deleting}
              onClick={() => void deleteAccount()}
            >
              {deleting ? 'Deleting' : 'Delete everything'}
            </button>
            <button type="button" className="btn-quiet w-full" onClick={close} disabled={deleting}>
              Keep my account
            </button>
          </div>
        </div>
      </Sheet>
    </>
  )
}