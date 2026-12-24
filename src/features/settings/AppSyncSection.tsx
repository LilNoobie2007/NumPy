import { useState } from 'react'
import { motion } from 'framer-motion'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CollapsibleCard } from '@/components/CollapsibleCard'
import { useToast } from '@/components/Toast'
import { hapticTap } from '@/lib/haptics'
import { supabase } from '@/lib/supabase'
import { useUserId } from '@/features/tracking/api'

export interface SyncTokenInfo {
  token_preview: string
  last_synced_at: string | null
  last_source: string | null
  last_summary: string | null
  created_at: string
}

const relFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export function useSyncTokenInfo() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['syncToken', uid],
    enabled: Boolean(uid),
    queryFn: async (): Promise<SyncTokenInfo | null> => {
      const { data, error } = await supabase
        .from('sync_tokens')
        .select('token_preview,last_synced_at,last_source,last_summary,created_at')
        .eq('user_id', uid)
        .maybeSingle()
      if (error) throw error
      return (data as SyncTokenInfo | null) ?? null
    },
  })
}

function syncEndpoint(): string {
  const base = String(import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/+$/, '')
  return `${base}/functions/v1/health-sync`
}

const SAMPLE_JSON = `{
  "steps": 8420,
  "workout_minutes": 40,
  "sleep_hours": 7.5,
  "source": "ios-shortcuts"
}`

export function AppSyncSection() {
  const uid = useUserId()
  const qc = useQueryClient()
  const toast = useToast()
  const info = useSyncTokenInfo()

  const [freshToken, setFreshToken] = useState<string | null>(null)
  const [platform, setPlatform] = useState<'android' | 'ios'>('android')
  const [busy, setBusy] = useState<'rotate' | 'revoke' | 'test' | null>(null)

  const endpoint = syncEndpoint()

  async function copy(text: string, label: string) {
    hapticTap()
    try {
      await navigator.clipboard.writeText(text)
      toast.show(`${label} copied.`)
    } catch {
      toast.show(`Couldn't copy ${label.toLowerCase()}.`, 'error')
    }
  }

  async function generateKey() {
    setBusy('rotate')
    const { data, error } = await supabase.rpc('rotate_sync_token')
    setBusy(null)
    if (error || typeof data !== 'string') {
      toast.show("Couldn't create sync key. Try again.", 'error')
      return
    }
    setFreshToken(data)
    await qc.invalidateQueries({ queryKey: ['syncToken', uid] })
    toast.show('Personal sync key ready. Copy it before leaving this page.')
  }

  async function disconnect() {
    setBusy('revoke')
    const { error } = await supabase.from('sync_tokens').delete().eq('user_id', uid)
    setBusy(null)
    if (error) {
      toast.show("Couldn't turn off App Sync.", 'error')
      return
    }
    setFreshToken(null)
    await qc.invalidateQueries({ queryKey: ['syncToken', uid] })
    toast.show('App Sync disconnected. Old keys stop working immediately.')
  }

  async function testConnection() {
    if (!freshToken) return
    setBusy('test')
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-sync-token': freshToken },
        body: JSON.stringify({ ping: true, source: 'in-app-test' }),
      })
      if (!res.ok) throw new Error('ping_failed')
      await qc.invalidateQueries({ queryKey: ['syncToken', uid] })
      toast.show('Connection verified!')
    } catch {
      toast.show("Test didn't reach the sync service. Check your connection.", 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <section className="card" aria-labelledby="sync-status-heading">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="sync-status-heading" className="text-xl font-bold">
              Auto-sync health apps
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              Pull daily steps, workouts, sleep &amp; heart rate from Samsung Health, Apex Wear, or Apple Health automatically.
            </p>
          </div>
          {info.data && (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Active
            </span>
          )}
        </div>

        {info.isLoading ? (
          <div role="status" aria-busy="true" className="mt-4 h-20 animate-pulse rounded-2xl bg-ink/5" />
        ) : info.data ? (
          <div className="mt-4 space-y-3">
            <div className="rounded-2xl bg-chalk/80 p-3.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">Sync key</span>
                <code className="num font-mono text-xs text-ink-soft">{info.data.token_preview}</code>
              </div>
              <p className="mt-1.5 text-xs text-ink-mute">
                {info.data.last_synced_at
                  ? `Last synced ${relFmt.format(new Date(info.data.last_synced_at))}${info.data.last_summary ? ` · ${info.data.last_summary}` : ''}`
                  : 'No sync received yet — open the phone setup guide below.'}
              </p>
            </div>

            {freshToken && (
              <div className="space-y-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                  Save this key now — for privacy it is hidden once you leave.
                </p>
                <code className="block break-all rounded-xl bg-surface px-3 py-2 font-mono text-xs text-ink">{freshToken}</code>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-ink !min-h-[40px] flex-1 !px-4 text-sm" onClick={() => void copy(freshToken, 'Sync key')}>
                    Copy key
                  </button>
                  <button
                    type="button"
                    className="btn-quiet !min-h-[40px] flex-1 !px-4 text-sm"
                    disabled={busy !== null}
                    onClick={() => void testConnection()}
                  >
                    {busy === 'test' ? 'Testing…' : 'Test connection'}
                  </button>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button type="button" className="btn-quiet !min-h-[44px] flex-1 text-sm" disabled={busy !== null} onClick={() => void generateKey()}>
                {busy === 'rotate' ? 'Creating…' : 'New key'}
              </button>
              <button
                type="button"
                className="btn-quiet !min-h-[44px] flex-1 !border-heart-dark/40 text-sm !text-heart-dark"
                disabled={busy !== null}
                onClick={() => void disconnect()}
              >
                {busy === 'revoke' ? 'Stopping…' : 'Disconnect'}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn-primary mt-4 w-full" disabled={busy !== null} onClick={() => void generateKey()}>
            {busy === 'rotate' ? 'Creating key…' : 'Enable App Sync'}
          </button>
        )}
      </section>

      <CollapsibleCard
        title="Phone setup guide"
        defaultOpen={!info.data}
        badge={<span className="rounded-full bg-chalk px-2.5 py-0.5 text-[11px] font-semibold text-ink-mute">One-time</span>}
      >
        <div className="space-y-3.5">
          <div role="tablist" className="inline-flex gap-1 rounded-full border border-ink/10 bg-chalk p-1 text-xs font-semibold">
            {(
              [
                { id: 'android', label: 'Android' },
                { id: 'ios', label: 'iPhone' },
              ] as const
            ).map((opt) => {
              const active = platform === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (!active) hapticTap()
                    setPlatform(opt.id)
                  }}
                  className={`relative whitespace-nowrap rounded-full px-4 py-1.5 transition-colors ${
                    active ? 'text-chalk' : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="sync-platform-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-ink shadow-sm"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              )
            })}
          </div>

          <div className="rounded-2xl bg-chalk/80 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink-mute">Sync link</span>
              <button type="button" className="link-action !min-h-[32px] !px-3 !text-xs" onClick={() => void copy(endpoint, 'Sync link')}>
                Copy link
              </button>
            </div>
            <code className="mt-1 block break-all font-mono text-[11px] text-ink-soft">{endpoint}</code>
          </div>

          {platform === 'android' ? (
            <ol className="list-decimal space-y-2 pl-5 text-sm text-ink-soft">
              <li>
                Turn on <strong>Health Connect</strong> inside <strong>Samsung Health</strong> or <strong>Apex Wear</strong> so your steps &amp; workouts sync automatically.
              </li>
              <li>
                Install a free Health Connect bridge app (like <strong>HC Webhook</strong>), allow reading Steps &amp; Exercise, and paste the <strong>Sync link</strong> above.
              </li>
              <li>
                Add header <code className="rounded bg-chalk px-1.5 py-0.5 font-mono text-xs text-ink">x-sync-token</code> with your sync key and set it to sync every 30–60 min.
              </li>
            </ol>
          ) : (
            <ol className="list-decimal space-y-2 pl-5 text-sm text-ink-soft">
              <li>
                Open Apple's <strong>Shortcuts</strong> app → <strong>Automation</strong> → <strong>New Automation</strong> (e.g., daily at 2 PM &amp; 9 PM).
              </li>
              <li>
                Add <strong>Find Health Samples</strong> for today's <strong>Steps</strong> (plus optional Workouts &amp; Sleep).
              </li>
              <li>
                Add <strong>Get Contents of URL</strong> → paste the <strong>Sync link</strong>, choose <strong>POST</strong>, set header{' '}
                <code className="rounded bg-chalk px-1.5 py-0.5 font-mono text-xs text-ink">x-sync-token</code> to your key, and use the sample format below.
              </li>
            </ol>
          )}

          <details className="rounded-2xl border border-ink/10 bg-chalk/50 p-3 text-xs">
            <summary className="cursor-pointer font-semibold text-ink">Advanced data format</summary>
            <pre className="mt-2 overflow-x-auto font-mono text-[11px] text-ink-soft">{SAMPLE_JSON}</pre>
            <p className="mt-2 text-ink-mute">
              Also accepts <code className="font-mono">heart_rate</code>, <code className="font-mono">weight_kg</code>, and optional{' '}
              <code className="font-mono">date</code> (<code className="font-mono">YYYY-MM-DD</code>).
            </p>
          </details>
        </div>
      </CollapsibleCard>
    </div>
  )
}