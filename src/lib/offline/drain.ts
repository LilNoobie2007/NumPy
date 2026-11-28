import { isNetworkError } from '@/lib/offline/fetch'
import { dequeueFirst, readOutbox } from '@/lib/offline/store'

export interface AuthLike {
  getSession: () => Promise<{ access_token: string; user: { id: string } } | null>
  refreshSession: () => Promise<{ access_token: string; user: { id: string } } | null>
}

export interface DrainResult {
  sent: number
  rejected: number
}

/**
 * Sends waiting changes in order, oldest first. Stops at the first sign of no connection (they
 * stay queued). Changes the server refuses for good are dropped and counted, because retrying
 * can't help. Kept free of the Supabase client so it can be tested on its own.
 */
export async function drain(auth: AuthLike, send: typeof fetch): Promise<DrainResult> {
  let sent = 0
  let rejected = 0
  let session = await auth.getSession()
  if (!session) return { sent, rejected }
  let refreshedOnce = false

  for (;;) {
    const op = readOutbox()[0]
    if (!op) break
    if (op.uid !== session.user.id) {
      dequeueFirst() // made under a different login: never send it as someone else
      rejected++
      continue
    }
    let res: Response
    try {
      res = await send(op.url, {
        method: op.method,
        headers: { ...op.headers, Authorization: `Bearer ${session.access_token}` },
        body: op.body,
      })
    } catch (e) {
      if (isNetworkError(e)) break
      throw e
    }

    if (res.ok) {
      dequeueFirst()
      sent++
    } else if (res.status === 401 && !refreshedOnce) {
      refreshedOnce = true
      const next = await auth.refreshSession()
      if (!next) break
      session = next
    } else if (res.status === 401 || res.status === 429 || res.status >= 500) {
      break // try again later
    } else {
      // 409 = already saved (a retry after a lost reply). Other 4xx = the server refuses it.
      dequeueFirst()
      if (res.status !== 409) rejected++
    }
  }
  return { sent, rejected }
}
