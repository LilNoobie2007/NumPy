import { useState } from 'react'
import { CollapsibleCard } from '@/components/CollapsibleCard'
import { Sheet } from '@/components/Sheet'
import { formatShort, todayISO } from '@/lib/dates'
import { DuoCoopCard } from '@/features/partner/DuoCoopCard'
import { EnterCodeCard, ShareCodeCard } from '@/features/partner/LinkCards'
import { PartnerDay } from '@/features/partner/PartnerDay'
import { PartnerNudgeBar } from '@/features/partner/PartnerNudgeBar'
import { SharingSection } from '@/features/partner/SharingSection'
import { usePartner, useLinkRealtime, usePartnerActions, type Partner as PartnerInfo } from '@/features/partner/api'

function SegmentedSwitch<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (next: T) => void
  options: readonly { value: T; label: string }[]
}) {
  return (
    <div role="tablist" className="grid grid-cols-2 gap-1 rounded-full border border-ink/10 bg-surface p-1">
      {options.map((opt) => {
        const active = value === opt.value
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`min-h-[40px] truncate rounded-full px-3 text-sm font-semibold transition active:scale-[0.98] ${
              active ? 'bg-ink text-chalk shadow-sm' : 'text-ink-soft hover:text-ink'
            }`}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

export default function Partner() {
  const partner = usePartner(15_000)
  useLinkRealtime()

  if (partner.isLoading) {
    return <div role="status" aria-busy="true" aria-label="Loading" className="h-64 animate-pulse rounded-3xl bg-ink/5" />
  }
  if (partner.isError) {
    return (
      <div className="card text-center" role="alert">
        <h1 className="text-xl font-bold">Couldn't load your partner link</h1>
        <p className="mt-1 text-ink-soft">Check your connection, then try again.</p>
        <button type="button" className="btn-ink mt-4" onClick={() => void partner.refetch()}>
          Try again
        </button>
      </div>
    )
  }
  return partner.data ? <LinkedView partner={partner.data} /> : <UnlinkedView />
}

function UnlinkedView() {
  const [tab, setTab] = useState<'link' | 'privacy'>('link')

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-3xl font-extrabold">Link your partner</h1>
        <p className="mt-1 text-sm text-ink-soft">One of you makes a code and the other enters it. Each code works once and lasts 2 hours.</p>
      </header>

      <SegmentedSwitch
        value={tab}
        onChange={setTab}
        options={[
          { value: 'link', label: 'Link up' },
          { value: 'privacy', label: 'Privacy' },
        ]}
      />

      {tab === 'link' ? (
        <div className="space-y-4">
          <ShareCodeCard />
          <EnterCodeCard />
        </div>
      ) : (
        <SharingSection partnerName={null} />
      )}
    </div>
  )
}

function LinkedView({ partner }: { partner: PartnerInfo }) {
  const [tab, setTab] = useState<'day' | 'sharing'>('day')
  const firstName = partner.name ? partner.name.split(' ')[0] : 'Partner'

  return (
    <div className="space-y-3.5">
      <header className="flex items-baseline justify-between gap-2">
        <h1 className="truncate text-3xl font-extrabold">{partner.name ?? 'Your partner'}</h1>
        <p className="shrink-0 text-xs font-medium text-ink-mute">
          Linked {formatShort(todayISO(new Date(partner.linkedAt)))}
        </p>
      </header>

      {partner.name === null && (
        <p className="text-sm text-ink-soft">They haven't finished setting up yet.</p>
      )}

      <SegmentedSwitch
        value={tab}
        onChange={setTab}
        options={[
          { value: 'day', label: `${firstName}'s day` },
          { value: 'sharing', label: 'Sharing & link' },
        ]}
      />

      {tab === 'day' ? (
        <div className="space-y-3.5">
          <PartnerNudgeBar partner={partner} />
          <CollapsibleCard title="Duo Co-op & streak" defaultOpen={false}>
            <div className="[&>section]:!border-0 [&>section]:!bg-transparent [&>section]:!p-0 [&>section]:!shadow-none">
              <DuoCoopCard partner={partner} />
            </div>
          </CollapsibleCard>
          <PartnerDay partner={partner} />
        </div>
      ) : (
        <div className="space-y-4">
          <SharingSection partnerName={partner.name} />
          <UnlinkCard partner={partner} />
        </div>
      )}
    </div>
  )
}

function UnlinkCard({ partner }: { partner: PartnerInfo }) {
  const actions = usePartnerActions()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const who = partner.name ?? 'your partner'

  async function confirm() {
    setBusy(true)
    const ok = await actions.unlink(partner.id)
    setBusy(false)
    if (ok) setOpen(false)
  }

  return (
    <section className="card" aria-labelledby="unlink-heading">
      <h2 id="unlink-heading" className="text-xl font-bold">
        Unlink
      </h2>
      <p className="mt-1 text-sm text-ink-soft">Stop sharing with {who}. You each keep your own data.</p>
      <button type="button" className="btn-quiet mt-4 w-full" onClick={() => setOpen(true)}>
        Unlink from {who}
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title={`Unlink from ${who}?`}>
        <p className="text-ink-soft">
          You will each keep your own data. {partner.name ?? 'Your partner'} will no longer see yours, and you won't see theirs. To link again, one of you makes a new code.
        </p>
        <button type="button" className="btn-primary mt-5 w-full" onClick={() => void confirm()} disabled={busy}>
          {busy ? 'Unlinking' : `Unlink from ${who}`}
        </button>
        <button type="button" className="btn-quiet mt-2 w-full" onClick={() => setOpen(false)}>
          Keep linked
        </button>
      </Sheet>
    </section>
  )
}