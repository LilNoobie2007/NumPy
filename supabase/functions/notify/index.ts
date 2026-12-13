// NumPy · the one Edge Function. Sends Web Push.
//
// Two ways in, both checked here (deploy with --no-verify-jwt):
//  1. The 5-minute database job sends the header x-notify-secret. We then send every push that
//     is waiting (notifications with push = true and pushed_at empty).
//  2. The signed-in app sends {"mode":"test"} with the person's own login. We send one test
//     push to that person only.
//
// Secrets (supabase secrets set ...): NOTIFY_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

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

/** Compares without leaking where the first difference is. */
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
}

interface PushResult {
  sent: number
  subs: number
  lastError?: string
}

/** Sends one message to every browser the person has signed up. Removes browsers that are gone or invalid. */
async function pushToUser(db: SupabaseClient, n: Pending): Promise<PushResult> {
  const { data: subs } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', n.user_id)
  const list = subs ?? []
  let sent = 0
  let lastError: string | undefined
  const payload = JSON.stringify({
    title: TITLES[n.category] ?? 'NumPy',
    body: n.body,
    tag: n.tag ?? n.category,
    url: '/app/notifications',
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

async function sendTest(authHeader: string): Promise<Response> {
  const token = authHeader.replace(/^Bearer\s+/i, '')
  const asUser = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { auth: { persistSession: false } })
  const { data: u } = await asUser.auth.getUser(token)
  const uid = u.user?.id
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
    }
    return json({ error: 'forbidden' }, 403)
  } catch (e) {
    console.error('notify error:', e)
    return json({ error: 'server_error' }, 500)
  }
})