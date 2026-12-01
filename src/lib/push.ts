import { supabase } from '@/lib/supabase'

const VAPID_KEY = ((import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? '').trim()

export type PushSupport =
  | 'ready' //          can ask for permission now
  | 'unsupported' //    this browser can't do push
  | 'needs-install' //  iPhone: only works after Add to Home Screen
  | 'not-configured' // no VAPID key in this build

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export function pushSupport(): PushSupport {
  if (isIOS() && !isStandalone()) return 'needs-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  if (!VAPID_KEY) return 'not-configured'
  return 'ready'
}

function keyToBytes(base64Url: string): Uint8Array {
  const pad = '='.repeat((4 - (base64Url.length % 4)) % 4)
  const raw = atob((base64Url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

function sameKey(existing: ArrayBuffer | null, expected: Uint8Array): boolean {
  if (!existing) return false
  const a = new Uint8Array(existing)
  if (a.length !== expected.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== expected[i]) return false
  return true
}

function bufferToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return ''
  let s = ''
  new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** The browser's current subscription, if this device is already signed up. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ready') return null
  const reg = await navigator.serviceWorker.ready
  return reg.pushManager.getSubscription()
}

export type EnableResult = 'enabled' | 'denied' | 'failed'

/** Asks permission (must be called from a tap), subscribes, and saves the subscription. */
export async function enablePush(): Promise<EnableResult> {
  if (pushSupport() !== 'ready') return 'failed'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'denied'
  try {
    const reg = await navigator.serviceWorker.ready
    const appKey = keyToBytes(VAPID_KEY)
    let sub = await reg.pushManager.getSubscription()
    if (sub && !sameKey(sub.options.applicationServerKey, appKey)) {
      await sub.unsubscribe().catch(() => undefined)
      sub = null
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appKey.buffer as ArrayBuffer,
      })
    }
    const { error } = await supabase.rpc('save_push_subscription', {
      p_endpoint: sub.endpoint,
      p_p256dh: bufferToBase64Url(sub.getKey('p256dh')),
      p_auth: bufferToBase64Url(sub.getKey('auth')),
    })
    if (error) throw error
    return 'enabled'
  } catch {
    return 'failed'
  }
}

/** Turns reminders off on this device. */
export async function disablePush(): Promise<void> {
  const sub = await currentSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

/** Re-saves the subscription for whoever is signed in (a browser can change hands). Quiet if not subscribed. */
export async function syncSubscription(): Promise<void> {
  try {
    if (pushSupport() !== 'ready' || Notification.permission !== 'granted') return
    const sub = await currentSubscription()
    if (!sub) return
    await supabase.rpc('save_push_subscription', {
      p_endpoint: sub.endpoint,
      p_p256dh: bufferToBase64Url(sub.getKey('p256dh')),
      p_auth: bufferToBase64Url(sub.getKey('auth')),
    })
  } catch {
    /* best effort */
  }
}

/** Asks the server to push a test message to this person. */
export async function sendTestPush(): Promise<'sent' | 'too_soon' | 'failed'> {
  const { data, error } = await supabase.functions.invoke('notify', { body: { mode: 'test' } })
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status
    return status === 429 ? 'too_soon' : 'failed'
  }
  return (data as { sent?: number })?.sent ? 'sent' : 'failed'
}