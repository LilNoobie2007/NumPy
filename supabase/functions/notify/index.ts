// NumPy · the one Edge Function. Sends Web Push.
//
// Three ways in, all checked here (deploy with --no-verify-jwt):
//  1. The 5-minute database job sends header x-notify-secret.
//  2. The signed-in app sends {"mode":"test"} to test push on the caller's own device.
//  3. The signed-in app sends {"mode":"poke","kind":"poke"|"reaction","emoji","message"} to push their linked partner.

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const env = (k: string) => (Deno.env.get(k) ?? '').trim()
const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })

let vapidReady = false
function ensureVapid(): string | null {
  if (vapidReady) return null
  const subject = env('VAPID_SUBJECT')
  const pub = env('VAPID_PUBLIC_KEY')
  const priv = env('VAPID_PRIVATE_KEY')
  if (!subject || !pub || !priv) return 'missing_vapid_secrets'
  try {
    webpush.setVapidDetails(subject, pub, priv)
    vapidReady = true
    return null
  } catch (e) {
    console.error('setVapidDetails failed:', e)
    return 'invalid_vapid_secrets'
  }
}

const TITLES: Record<string, string> = {
  water: 'Paani Piyo Cutie 💧',
  steps: 'Chalo Walk Pe 👟',
  weight: 'Morning Check-in ☀️',
  food: 'Khaana Khaaya? 🍽️',
  mood: 'Dil Ka Haal ✨',
  period: 'Care Check-in ❤️',
  goals: 'Goal Done 🔥',
  partner: 'Sweet Update 💌',
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a)
  const y = new TextEncoder().encode(b)
  if (x.length !== y.length) return false
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i]
  return diff === 0
}

interface Pending {
  id: string
  user_id: string
  category: string
  body: string
  tag?: string
  url?: string
}

interface PushResult {
  sent: number
  subs: number
  lastError?: string
}

async function pushToUser(db: SupabaseClient, n: Pending): Promise<PushResult> {
  const { data: subs } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', n.user_id)
  const list = subs ?? []
  let sent = 0
  let lastError: string | undefined
  const payload = JSON.stringify({
    title: TITLES[n.category] ?? 'NumPy',
    body: n.body,
    tag: n.tag ?? n.category,
    url: n.url ?? '/app/notifications',
  })
  for (const s of list) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
        TTL: 60 * 60 * 6,
        urgency: 'high',
      })
      sent++
    } catch (e) {
      const err = e as { statusCode?: number; body?: string; message?: string }
      const code = err.statusCode
      lastError = `${code ?? 'err'}: ${err.body || err.message || 'push_failed'}`
      console.error('webpush failed:', s.id, lastError)
      if (code === 401 || code === 403 || code === 404 || code === 410) {
        await db.from('push_subscriptions').delete().eq('id', s.id)
      }
    }
  }
  return { sent, subs: list.length, lastError }
}

async function sendWaiting(): Promise<{ claimed: number; sent: number }> {
  const { data, error } = await admin
    .from('notifications')
    .update({ pushed_at: new Date().toISOString() })
    .eq('push', true)
    .is('pushed_at', null)
    .gt('created_at', new Date(Date.now() - 24 * 3600 * 1000).toISOString())
    .select('id, user_id, category, body')
    .limit(500)
  if (error) throw error
  let sent = 0
  for (const n of (data ?? []) as Pending[]) sent += (await pushToUser(admin, n)).sent
  return { claimed: data?.length ?? 0, sent }
}

async function getAuthedUid(authHeader: string): Promise<string | null> {
  const token = authHeader.replace(/^Bearer\s+/i, '')
  const asUser = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { auth: { persistSession: false } })
  const { data: u } = await asUser.auth.getUser(token)
  return u.user?.id ?? null
}

async function sendTest(authHeader: string): Promise<Response> {
  const uid = await getAuthedUid(authHeader)
  if (!uid) return json({ error: 'not_authenticated' }, 401)

  const key = `t:${Math.floor(Date.now() / 60000)}`
  const body = 'Sab set hai! Ab se tumhare pyaare (aur thode naughty) reminders yahin aayenge ✨'
  const { data: row, error } = await admin
    .from('notifications')
    .insert({ user_id: uid, category: 'goals', kind: 'test', body, push: false, dedupe_key: key })
    .select('id, user_id, category, body')
    .maybeSingle()
  if (error || !row) return json({ error: 'too_soon' }, 429)
  const res = await pushToUser(admin, { ...(row as Pending), tag: key })
  return json({ sent: res.sent, subs: res.subs, reason: res.lastError })
}

async function sendPoke(authHeader: string, payload: { kind?: string; message?: string }): Promise<Response> {
  const uid = await getAuthedUid(authHeader)
  if (!uid) return json({ error: 'not_authenticated' }, 401)

  const kind = payload.kind === 'reaction' ? 'reaction' : 'poke'
  const msg = String(payload.message ?? '').trim().slice(0, 120)
  if (!msg) return json({ error: 'empty_message' }, 400)

  // Resolve linked partner securely on the server
  const { data: myMem } = await admin.from('partnership_members').select('partnership_id').eq('user_id', uid).maybeSingle()
  if (!myMem?.partnership_id) return json({ error: 'no_partner' }, 404)

  const { data: partnerMem } = await admin
    .from('partnership_members')
    .select('user_id')
    .eq('partnership_id', myMem.partnership_id)
    .neq('user_id', uid)
    .maybeSingle()
  const partnerId = partnerMem?.user_id as string | undefined
  if (!partnerId) return json({ error: 'no_partner' }, 404)

  const { data: sender } = await admin.from('profiles').select('name').eq('id', uid).maybeSingle()
  const senderName = (sender?.name as string | undefined)?.split(' ')[0] ?? 'Your partner'

  // Rate limit: 1 poke per hour, 1 reaction per 2 minutes
  const windowMs = kind === 'poke' ? 3600_000 : 120_000
  const key = `p:${uid}:${kind}:${Math.floor(Date.now() / windowMs)}`
  const fullBody = `${senderName}: ${msg}`

  const { data: row, error } = await admin
    .from('notifications')
    .insert({
      user_id: partnerId,
      category: 'partner',
      kind,
      body: fullBody,
      push: false,
      pushed_at: new Date().toISOString(),
      dedupe_key: key,
    })
    .select('id, user_id, category, body')
    .maybeSingle()

  if (error || !row) return json({ error: 'too_soon' }, 429)

  const res = await pushToUser(admin, { ...(row as Pending), tag: key, url: '/app/partner' })
  return json({ sent: res.sent, subs: res.subs })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const vapidErr = ensureVapid()
  if (vapidErr) return json({ error: vapidErr }, 500)

  try {
    const secretHeader = req.headers.get('x-notify-secret')
    if (secretHeader !== null) {
      if (!env('NOTIFY_SECRET') || !safeEqual(secretHeader, env('NOTIFY_SECRET'))) return json({ error: 'forbidden' }, 403)
      return json(await sendWaiting())
    }

    const auth = req.headers.get('authorization')
    if (auth) {
      const body = await req.json().catch(() => ({}))
      if (body?.mode === 'test') return await sendTest(auth)
      if (body?.mode === 'poke') return await sendPoke(auth, body)
    }
    return json({ error: 'forbidden' }, 403)
  } catch (e) {
    console.error('notify error:', e)
    return json({ error: 'server_error' }, 500)
  }
})