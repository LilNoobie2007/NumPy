import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORY_LABEL, timeAgo, type Notif, type NotifCategory } from '@/lib/notifications'
import { useFeedActions, useNotifications } from './api'

const DOT: Record<NotifCategory, string> = {
  water: 'bg-sea',
  steps: 'bg-marigold',
  weight: 'bg-violet',
  food: 'bg-marigold',
  mood: 'bg-violet',
  period: 'bg-heart-deep',
  goals: 'bg-heart-deep',
  partner: 'bg-sea',
}

export default function Notifications() {
  const feed = useNotifications()
  const { markAllRead, remove, clearAll } = useFeedActions()
  const items = feed.data ?? []
  const unread = items.filter((n) => !n.read_at).length

  // Opening the page counts as reading, but keep the "new" markers on screen until you leave.
  const seen = useRef<Set<string>>(new Set())
  useEffect(() => {
    for (const n of items) if (!n.read_at) seen.current.add(n.id)
  }, [items])
  useEffect(() => {
    if (unread > 0 && !markAllRead.isPending) markAllRead.mutate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unread])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Notifications</h1>
        {items.length > 0 && (
          <button type="button" className="link-action" onClick={() => clearAll.mutate()} disabled={clearAll.isPending}>
            Clear all
          </button>
        )}
      </div>

      {feed.isLoading && <div role="status" aria-busy="true" aria-label="Loading notifications" className="h-40 animate-pulse rounded-3xl bg-ink/5" />}

      {feed.isError && (
        <div className="card text-center" role="alert">
          <p className="font-semibold">Couldn't load your notifications.</p>
          <button type="button" className="btn-ink mt-3" onClick={() => void feed.refetch()}>
            Try again
          </button>
        </div>
      )}

      {!feed.isLoading && !feed.isError && items.length === 0 && (
        <div className="card text-center">
          <h2 className="text-xl font-bold">All quiet</h2>
          <p className="mt-1 text-ink-soft">Reminders and goal cheers show up here. Choose which ones you want in Settings.</p>
          <Link to="/app/settings" className="btn-ink mt-4 inline-flex">
            Open settings
          </Link>
        </div>
      )}

      {items.length > 0 && (
        <ul className="space-y-3">
          {items.map((n) => (
            <Row key={n.id} n={n} isNew={seen.current.has(n.id)} onDelete={() => remove.mutate(n.id)} />
          ))}
        </ul>
      )}
    </div>
  )
}

function Row({ n, isNew, onDelete }: { n: Notif; isNew: boolean; onDelete: () => void }) {
  return (
    <li className="card flex items-start gap-3 !p-4">
      <span aria-hidden="true" className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${DOT[n.category] ?? 'bg-ink/40'}`} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink-mute">
          {CATEGORY_LABEL[n.category] ?? 'NumPy'}
          {isNew && <span className="ml-2 rounded-full bg-heart-soft px-2 py-0.5 text-xs font-bold text-heart-dark">New</span>}
        </p>
        <p className="mt-0.5 break-words">{n.body}</p>
        <p className="mt-1 text-xs text-ink-mute">{timeAgo(n.created_at)}</p>
      </div>
      <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-mute hover:bg-ink/5" aria-label="Delete this notification" onClick={onDelete}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </li>
  )
}
