import { dismissRejected, useSyncStatus } from '@/lib/offline/sync'
import { useOnline } from '@/lib/useOnline'

const plural = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`

/** Tells you when you're offline, what is waiting to sync, and anything that could not be saved. */
export function OfflineBanner() {
  const online = useOnline()
  const { pending, rejected, syncing } = useSyncStatus()

  let text: string | null = null
  if (!online) {
    text = pending > 0 ? `You're offline. ${plural(pending)} saved on this device, and they'll sync when you're back.` : "You're offline. You can keep logging, and it'll sync when you're back."
  } else if (pending > 0) {
    text = syncing ? `Syncing ${plural(pending)}` : `${plural(pending)} waiting to sync`
  }

  return (
    <div role="status" aria-live="polite" className="mb-3 space-y-2 empty:hidden">
      {text && <p className="rounded-2xl bg-night px-4 py-3 text-center text-sm font-semibold text-white">{text}</p>}
      {rejected > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-heart-soft px-4 py-3 text-sm font-semibold text-heart-dark">
          <p>
            {plural(rejected)} couldn't be saved. The server turned {rejected === 1 ? 'it' : 'them'} down, for example a day that hasn't happened yet.
          </p>
          <button type="button" className="link-action shrink-0 !text-heart-dark" onClick={dismissRejected}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  )
}
