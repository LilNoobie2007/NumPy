import { useState } from 'react'
import { Sheet } from '@/components/Sheet'
import { formatShort, todayISO } from '@/lib/dates'
import { EnterCodeCard, ShareCodeCard } from '@/features/partner/LinkCards'
import { PartnerDay } from '@/features/partner/PartnerDay'
import { SharingSection } from '@/features/partner/SharingSection'
import { usePartner, useLinkRealtime, usePartnerActions, type Partner as PartnerInfo } from '@/features/partner/api'

export default function Partner() {
  // Poll gently as well as listening, so a code redeemed on another device flips this screen quickly.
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
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-3xl font-extrabold">Link your partner</h1>
        <p className="mt-1 text-ink-soft">One of you makes a code and the other enters it. Each code works once and lasts 2 hours.</p>
      </header>
      <ShareCodeCard />
      <EnterCodeCard />
      <SharingSection partnerName={null} />
    </div>
  )
}

function LinkedView({ partner }: { partner: PartnerInfo }) {
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-3xl font-extrabold">{partner.name ?? 'Your partner'}</h1>
        <p className="mt-1 text-ink-soft">
          Linked since {formatShort(todayISO(new Date(partner.linkedAt)))}
          {partner.name === null && ' · They haven\'t finished setting up yet.'}
        </p>
      </header>
      <PartnerDay partner={partner} />
      <SharingSection partnerName={partner.name} />
      <UnlinkCard partner={partner} />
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
        <button type="button" className="link-action mt-2 w-full text-center" onClick={() => setOpen(false)}>
          Keep linked
        </button>
      </Sheet>
    </section>
  )
}
