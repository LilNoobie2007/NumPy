// Writes made without a connection wait here (the "outbox") and are sent when you are back online.
// Kept in localStorage: each entry is tiny, it works synchronously, and it survives closing the app.
// If storage is blocked (some private windows), it falls back to memory and is lost on reload.

export interface QueuedWrite {
  id: string
  /** whose login made the change; never sent under anyone else's */
  uid: string
  url: string
  method: string
  /** everything except the login token, which is attached fresh when sending */
  headers: Record<string, string>
  body: string | null
  at: number
}

const KEY = 'numpy-outbox-v1'
export const MAX_QUEUED = 500

let memory: QueuedWrite[] = []
let useMemory = false
const listeners = new Set<() => void>()

function hasStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined'
  } catch {
    return false
  }
}

export function readOutbox(): QueuedWrite[] {
  if (useMemory || !hasStorage()) return memory
  try {
    const raw = localStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as QueuedWrite[]) : []
  } catch {
    return memory
  }
}

function writeOutbox(list: QueuedWrite[]) {
  memory = list
  if (!useMemory && hasStorage()) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list))
    } catch {
      useMemory = true // storage full or blocked: keep going in memory
    }
  }
  listeners.forEach((l) => l())
}

export const pendingCount = () => readOutbox().length

/** Returns false when the queue is full (the caller then reports a normal failure). */
export function enqueue(w: Omit<QueuedWrite, 'id' | 'at'>): boolean {
  const list = readOutbox()
  if (list.length >= MAX_QUEUED) return false
  writeOutbox([...list, { ...w, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, at: Date.now() }])
  return true
}

/** Removes the oldest entry (after it was sent, or rejected for good). */
export function dequeueFirst() {
  writeOutbox(readOutbox().slice(1))
}

export function subscribeOutbox(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

// ───────────────────────── saved copy of what was on screen ─────────────────────────
const DB = 'numpy-offline'
const STORE = 'kv'

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    try {
      const req = indexedDB.open(DB, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export async function kvGet<T>(key: string): Promise<T | null> {
  const db = await openDb()
  if (!db) return null
  return new Promise((resolve) => {
    const req = db.transaction(STORE).objectStore(STORE).get(key)
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null)
    req.onerror = () => resolve(null)
  })
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(value, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
    tx.onabort = () => resolve()
  })
}

export async function kvDelete(key: string): Promise<void> {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
    tx.onabort = () => resolve()
  })
}

export const CACHE_KEY = 'query-cache'

/** Forget everything kept on this device for offline use. Called on sign-out and account deletion. */
export async function clearOfflineData(): Promise<void> {
  writeOutbox([])
  await kvDelete(CACHE_KEY)
}
