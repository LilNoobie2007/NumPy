import { dehydrate, hydrate, type QueryClient } from '@tanstack/react-query'
import { CACHE_KEY, kvGet, kvSet } from '@/lib/offline/store'

// Keeps a copy of what the app last showed, so reopening it offline still has your days, goals and
// calendar. The copy lives only in this browser and is wiped on sign-out.

const VERSION = 1
const MAX_AGE_MS = 30 * 24 * 3600 * 1000
const MAX_QUERIES = 300
/** never kept: one-off secrets and anything that must be fresh */
const SKIP = new Set(['invite', 'pushSubs'])

interface Saved {
  v: number
  savedAt: number
  state: ReturnType<typeof dehydrate>
}

export async function restoreQueryCache(qc: QueryClient): Promise<void> {
  try {
    const saved = await Promise.race([kvGet<Saved>(CACHE_KEY), new Promise<null>((r) => window.setTimeout(() => r(null), 1500))])
    if (!saved || saved.v !== VERSION || Date.now() - saved.savedAt > MAX_AGE_MS) return
    hydrate(qc, saved.state)
  } catch {
    /* start fresh */
  }
}

export function startPersisting(qc: QueryClient): () => void {
  let timer: number | undefined

  const save = () => {
    timer = undefined
    const state = dehydrate(qc, {
      shouldDehydrateQuery: (q) => q.state.status === 'success' && !SKIP.has(String(q.queryKey[0])),
    })
    state.queries = state.queries.sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt).slice(0, MAX_QUERIES)
    void kvSet(CACHE_KEY, { v: VERSION, savedAt: Date.now(), state } satisfies Saved)
  }
  const schedule = () => {
    if (timer === undefined) timer = window.setTimeout(save, 2000)
  }

  const unsub = qc.getQueryCache().subscribe(schedule)
  const onHide = () => {
    if (document.visibilityState === 'hidden') save()
  }
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('pagehide', save)

  return () => {
    unsub()
    document.removeEventListener('visibilitychange', onHide)
    window.removeEventListener('pagehide', save)
    if (timer !== undefined) window.clearTimeout(timer)
  }
}
