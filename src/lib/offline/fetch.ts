import { enqueue, pendingCount } from '@/lib/offline/store'

// Wraps fetch for the Supabase client. When a log write can't reach the server (no connection),
// it is saved in the outbox and the app is told "saved", so every screen keeps working offline
// without knowing about it. Only writes to the daily log tables are saved this way. Settings,
// partner linking, account deletion and anything else that must be confirmed by the server still
// fail honestly when offline.

export const realFetch: typeof fetch = (...args) => globalThis.fetch(...args)

const LOG_TABLES = '(weight_logs|water_logs|step_logs|mood_logs|food_logs|period_logs|wellness_logs)'
const QUEUEABLE = new RegExp(`/rest/v1/${LOG_TABLES}(\\?|$)`)
const WRITES = new Set(['POST', 'PATCH', 'DELETE'])

let onQueued: () => void = () => undefined
/** The sync code registers here so it can try sending as soon as something is queued. */
export const setOnQueued = (fn: () => void) => {
  onQueued = fn
}

export function isNetworkError(e: unknown): boolean {
  if (e instanceof DOMException && e.name === 'AbortError') return false
  if (e instanceof TypeError) return true
  const msg = e instanceof Error ? e.message : ''
  return /failed to fetch|networkerror|load failed|network request failed/i.test(msg)
}

/** The user id inside a login token, or null. The token is only read, never checked: the server checks it. */
export function uidFromAuthHeader(h: string | null): string | null {
  const token = h?.replace(/^Bearer\s+/i, '')
  const part = token?.split('.')[1]
  if (!part) return null
  try {
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='))) as { sub?: unknown }
    return typeof json.sub === 'string' ? json.sub : null
  } catch {
    return null
  }
}

function queuedResponse(method: string): Response {
  return new Response(null, { status: method === 'POST' ? 201 : 204, headers: { 'x-numpy-queued': '1' } })
}

export function offlineFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : null
  const method = (init?.method ?? 'GET').toUpperCase()
  if (!url || !WRITES.has(method) || !QUEUEABLE.test(url)) return realFetch(input, init)

  const headers = new Headers(init?.headers)
  const uid = uidFromAuthHeader(headers.get('authorization'))
  if (!uid) return realFetch(input, init)

  const save = (): Response | null => {
    const kept: Record<string, string> = {}
    headers.forEach((v, k) => {
      if (k !== 'authorization') kept[k] = v
    })
    const body = typeof init?.body === 'string' ? init.body : null
    if (init?.body != null && body === null) return null // not something we can store
    if (!enqueue({ uid, url, method, headers: kept, body })) return null
    onQueued()
    return queuedResponse(method)
  }

  // Keep order: while anything is waiting, new writes wait behind it.
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  if (offline || pendingCount() > 0) {
    const r = save()
    if (r) return Promise.resolve(r)
    if (offline) return Promise.reject(new TypeError('Failed to fetch'))
  }

  return realFetch(input, init).catch((e: unknown) => {
    if (isNetworkError(e)) {
      const r = save()
      if (r) return r
    }
    throw e
  })
}
