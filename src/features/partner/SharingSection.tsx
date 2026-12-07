import { useState } from 'react'
import { useProfile } from '@/app/useProfile'
import { Sheet } from '@/components/Sheet'
import { Switch } from '@/components/Switch'
import { SHARE_ITEMS } from '@/lib/partner'
import { useMyShareSettings, usePartnerActions } from '@/features/partner/api'

/** Per-metric switches for what your partner can see. Used before and after linking. */
export function SharingSection({ partnerName }: { partnerName: string | null }) {
  const { data: profile } = useProfile()
  const shares = useMyShareSettings()
  const actions = usePartnerActions()
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)

  const who = partnerName ?? 'your partner'
  // Period sharing is only offered to people who track periods.
  const items = SHARE_ITEMS.filter((i) => i.metric !== 'periods' || profile?.tracks_periods)
  const enabledCount = shares.data ? items.filter((i) => shares.data[i.metric]).length : null

  async function confirmPeriods() {
    setBusy(true)
    const ok = await actions.setShare('periods', true)
    setBusy(false)
    if (ok) setConsent(false)
  }

  return (
    <section className="card !p-4" aria-labelledby="share-heading">
      <div className="flex items-center justify-between gap-3">
        <h2 id="share-heading" className="text-lg font-bold">
          {partnerName ? `What ${partnerName} can see` : 'What your partner will see'}
        </h2>
        {enabledCount !== null && (
          <span className="shrink-0 rounded-full bg-ink/10 px-2.5 py-1 text-xs font-semibold text-ink">
            {enabledCount}/{items.length} on
          </span>
        )}
      </div>
      <p className="mt-1 text-xs text-ink-soft">
        {partnerName ? `Turn something off and ${partnerName} loses access immediately.` : 'Applies once you link—changeable anytime.'} Read-only.
      </p>

      {shares.isLoading && <div role="status" aria-busy="true" aria-label="Loading sharing settings" className="mt-3 h-40 animate-pulse rounded-2xl bg-ink/5" />}
      {shares.isError && (
        <div role="alert" className="mt-3 space-y-2">
          <p className="text-sm text-ink-soft">Couldn't load your sharing settings.</p>
          <button type="button" className="link-action" onClick={() => void shares.refetch()}>
            Try again
          </button>
        </div>
      )}

      {shares.data && (
        <ul className="mt-2 divide-y divide-ink/10">
          {items.map((item) => (
            <li key={item.metric} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{item.label}</p>
                <p className="text-xs text-ink-mute">{item.hint}</p>
              </div>
              <Switch
                checked={shares.data[item.metric]}
                label={`Share ${item.label}`}
                onChange={(next) => {
                  // Turning periods on needs an explicit yes first.
                  if (item.metric === 'periods' && next) setConsent(true)
                  else void actions.setShare(item.metric, next)
                }}
              />
            </li>
          ))}
        </ul>
      )}

      <Sheet open={consent} onClose={() => setConsent(false)} title="Share your periods?">
        <p className="text-ink-soft">
          {partnerName ? partnerName : 'Your partner'} will see the days you log as period days, including past ones, along with your flow and symptoms.
        </p>
        <p className="mt-3 text-ink-soft">You can turn this off whenever you like, and they lose access right away. Nothing else changes.</p>
        <button type="button" className="btn-primary mt-5 w-full" onClick={() => void confirmPeriods()} disabled={busy}>
          {busy ? 'Saving' : `Share with ${who}`}
        </button>
        <button type="button" className="btn-quiet mt-2 w-full" onClick={() => setConsent(false)}>
          Not now
        </button>
      </Sheet>
    </section>
  )
}