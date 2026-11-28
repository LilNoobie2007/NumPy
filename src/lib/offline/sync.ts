import { useSyncExternalStore } from 'react'
import { supabase } from '@/lib/supabase'
import { drain, type AuthLike, type DrainResult } from '@/lib/offline/drain'
import { realFetch, setOnQueued } from '@/lib/offline/fetch'
import { pendingCount, subscribeOutbox } from '@/lib/offline/store'

export interface SyncStatus {
  pending: number
  /** changes the server refused for good (for example a day that hadn't happened yet) */
  rejected: number
  syncing: boolean
}

let status: SyncStatus = { pending: pendingCount(), rejected: 0, syncing: false }
const listeners = new Set<() => void>()
function update(patch: Partial<SyncStatus>) {
  status = { ...status, pending: pendingCount(), ...patch }
  listeners.forEach((l) => l())
}
subscribeOutbox(() => update({}))

export const getSyncStatus = () => status
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
export const useSyncStatus = () => useSyncExternalStore(subscribe, getSyncStatus, getSyncStatus)
export const dismissRejected = () => update({ rejected: 0 })

let flushing = false
let afterSync: () => void = () => undefined
/** Called after at least one saved change was sent, so screens can reload from the server. */
export const setAfterSync = (fn: () => void) => {
  afterSync = fn
}

const auth: AuthLike = {
  getSession: async () => (await supabase.auth.getSession()).data.session,
  refreshSession: async () => (await supabase.auth.refreshSession()).data.session,
}

/** Sends waiting changes in order. Stops at the first sign of no connection and tries again later. */
export async function flush(): Promise<void> {
  if (flushing || pendingCount() === 0) return
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return
  flushing = true
  update({ syncing: true })
  let result: DrainResult = { sent: 0, rejected: 0 }
  try {
    result = await drain(auth, realFetch)
  } catch {
    /* unexpected: leave everything queued and try again later */
  } finally {
    flushing = false
    update({ syncing: false, rejected: status.rejected + result.rejected })
    if (result.sent > 0 || result.rejected > 0) afterSync()
  }
}

setOnQueued(() => {
  void flush()
})
