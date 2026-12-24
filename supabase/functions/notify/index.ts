// NumPy · the one Edge Function. Sends Web Push.
//
// Three ways in, all checked here (deploy with --no-verify-jwt):
//  1. The 5-minute database job sends header x-notify-secret.
//  2. The signed-in app sends {"mode":"test"} to test push on the caller's own device (15-day rotation).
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

// 16 distinct titles per category so daily notifications stay fresh for >15 days
const TITLE_POOLS: Record<string, readonly string[]> = {
  water: [
    'Paani Piyo Cutie 💧',
    'Sip Break Time 💧',
    'Hydration Check ✨',
    'Bottle Calling 💧',
    'Ek Glass Paani? 💧',
    'Glow Check-in ✨',
    'Thoda Paani Ho Jaye 💧',
    'Stay Fresh 💧',
    'Sip O’Clock 💧',
    'Quick Water Break 💧',
    'Paani Reminder ❤️',
    'Hydrate & Shine ✨',
    'Bottle Misses You 💧',
    'Fresh Sip Alert 💧',
    'Water Ring Waiting 💧',
    'Chhota Sa Sip Break 💧',
  ],
  steps: [
    'Chalo Walk Pe 👟',
    'Stretch & Stroll 👟',
    'Fresh Air Time 🌙',
    'Walk Break ✨',
    'Shoes Are Waiting 👟',
    'Evening Stroll? 👟',
    'Move A Little 👟',
    'Step Check-in 👟',
    'Quick Round Maarein? 👟',
    'Leg Stretch Time ✨',
    'Walk & Vibe 🎧',
    'Steps Ring Calling 👟',
    'Thoda Tehel Lo 👟',
    'Outdoor Break 🌿',
    'Mini Walk Alert 👟',
    'Chalo Thoda Chalein 👟',
  ],
  weight: [
    'Morning Check-in ☀️',
    'Good Morning ✨',
    'Quick Weigh-in ☀️',
    '5-Second Check-in ☀️',
    'Subah Ka Check-in ☀️',
    'Fresh Day, Fresh Dot ✨',
    'Scale Says Hi ☀️',
    'Morning Routine ✨',
    'Quick Scale Tap ☀️',
    'Start Light ☀️',
    'Daily Trend Dot ✨',
    'Subah Ho Gayi ☀️',
    'Easy Morning Log ☀️',
    'One-Tap Check-in ✨',
    'New Day Check-in ☀️',
    'Morning Attendance ☀️',
  ],
  food: [
    'Khaana Khaaya? 🍽️',
    'Meal Check-in 🍽️',
    'Lunch Break Time 🍛',
    'Tummy Check 🍽️',
    'Kya Banaya Aaj? 🍽️',
    'Fuel Up Time ✨',
    'Food Log Check 🍽️',
    'Eat Well ❤️',
    'Proper Break Lo 🍽️',
    'Kuch Tasty Khaaya? 🍽️',
    'Midday Meal Alert 🍛',
    'Skip Mat Karna 🍽️',
    'Energy Refill Time ✨',
    'Quick Meal Note 🍽️',
    'Aaj Ka Menu? 🍽️',
    'Bhookh Lagi Hogi 🍽️',
  ],
  mood: [
    'Dil Ka Haal ✨',
    'Kaisa Raha Din? 🌙',
    'Evening Check-in ✨',
    'Vibe Check ❤️',
    'How Are You Really? 🌙',
    'Mood Tap Time ✨',
    'Din Ka Review 🌙',
    'Aaj Ka Vibe? ✨',
    'One-Tap Check-in ❤️',
    'Unwind & Log 🌙',
    'Feelings Check ✨',
    'Before Bed Check-in 🌙',
    'Aaj Kaisa Laga? ❤️',
    'Quiet Pause ✨',
    'Pick Today’s Face 🌙',
    'Heart Check-in ❤️',
  ],
  period: [
    'Care Check-in ❤️',
    'Gentle Check-in 🤗',
    'Cycle Update ✨',
    'Take It Slow ❤️',
    'Comfort First ☕',
    'Calendar Check-in ❤️',
    'Soft Reminder ✨',
    'Checking On You ❤️',
    'Rest & Care 🤗',
    'Period Log Check ❤️',
    'Warm Hugs Check-in 🤗',
    'Quick Cycle Note ✨',
    'How Are You Feeling? ❤️',
    'Cozy Day Check-in ☕',
    'Gentle Nudge ❤️',
    'Cycle Calendar Note ✨',
  ],
  goals: [
    'Goal Done 🔥',
    'Ring Closed ✨',
    'Kamaal Kar Diya 🎉',
    'Win Unlocked 🔥',
    'So Proud ❤️',
    'Target Hit ✨',
    'Shabaash 🔥',
    'Daily Win 🎉',
    'Consistency Flex ✨',
    'Mission Complete 🔥',
    'Look At You Go ✨',
    '100% Done 🎉',
    'Pure Discipline 🔥',
    'Another Win ❤️',
    'Nailed It ✨',
    'Champion Vibes 🔥',
  ],
  partner: [
    'Sweet Update 💌',
    'Partner Alert ❤️',
    'Love & Nudges 💌',
    'Duo Update ✨',
    'Someone Pinged You 💌',
    'Partner Win 🎉',
    'Cute Heads-up 💌',
    'From Your Partner ❤️',
    'Duo Energy 🔥',
    'Sweet Ping 💌',
    'Partner Spotlight ✨',
    'A Little Cheer 💌',
    'Duo Check-in ❤️',
    'Partner Update 💌',
    'Heart Ping ❤️',
    'Special Note 💌',
  ],
}

const TEST_POOL: readonly string[] = [
  'Sab set hai! Ab se tumhare pyaare reminders bilkul time pe yahin aayenge ✨',
  'Ping successful! NumPy ke notifications bilkul smooth chal rahe hain 💌',
  'Loud and clear! Ab paani, walk aur partner pokes sab yahin milenge 💧',
  'Test passed with flying colors! Tumhara phone bilkul ready hai ✨',
  'Knock knock! NumPy ka notification system 100% active hai 🔔',
  'All green! Ab ek bhi cute reminder ya partner cheer miss nahi hoga ❤️',
  'Signal crystal clear! Aaj se har chhoti jeet yahin celebrate hogi 🎉',
  'Boom! Push notifications bilkul makkhan chal rahe hain ✨',
  'Hello ji! Bas check kar rahe the ki tumhara notification bell jag raha hai ya nahi 😉',
  'Delivery confirmed! Ab roz fresh reminders milenge bina repeat hue 💌',
  'Connected! Tumhara phone aur NumPy ab best friends ban chuke hain ✨',
  'Test ping received! Ab partner pokes seedha lock screen pe aayenge ❤️',
  'Ready to roll! Push alerts bilkul perfect set ho chuke hain 🔔',
  'Check 1-2-3! NumPy ke reminders ab bina ruke pahunchenge ✨',
  'Sweet! Notification test done—ab aaram se apna din enjoy karo ☀️',
  'Locked in! Har goal aur partner update ab instant aayega 🔥',
]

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

/** Deterministic daily rotation across 16 titles (plus optional salt for multi-event categories). */
function pickTitle(category: string, salt = 0): string {
  const pool = TITLE_POOLS[category]
  if (!pool || pool.length === 0) return 'NumPy'
  const dayNumber = Math.floor(Date.now() / 86_400_000)
  return pool[(dayNumber + salt) % pool.length]
}

function idSalt(id: string): number {
  let acc = 0
  for (let i = 0; i < Math.min(id.length, 8); i++) acc += id.charCodeAt(i)
  return acc
}

interface Pending {
  id: string
  user_id: string
  category: string
  body: string
  tag?: string
  url?: string
  titleSalt?: number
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
    title: pickTitle(n.category, n.titleSalt ?? 0),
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

  // Check last 15 days of test notifications so test pushes also stay fresh
  const since = new Date(Date.now() - 15 * 86_400_000).toISOString()
  const { data: recent } = await admin
    .from('notifications')
    .select('body')
    .eq('user_id', uid)
    .eq('kind', 'test')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(32)

  const used = new Set((recent ?? []).map((r: { body: string }) => r.body))
  const fresh = TEST_POOL.filter((line) => !used.has(line))
  const candidates = fresh.length > 0 ? fresh : TEST_POOL
  const body = candidates[Math.floor(Math.random() * candidates.length)]

  const key = `t:${Math.floor(Date.now() / 60000)}`
  const { data: row, error } = await admin
    .from('notifications')
    .insert({ user_id: uid, category: 'goals', kind: 'test', body, push: false, dedupe_key: key })
    .select('id, user_id, category, body')
    .maybeSingle()
  if (error || !row) return json({ error: 'too_soon' }, 429)
  const res = await pushToUser(admin, { ...(row as Pending), tag: key, titleSalt: (recent?.length ?? 0) + 1 })
  return json({ sent: res.sent, subs: res.subs, reason: res.lastError })
}

async function sendPoke(authHeader: string, payload: { kind?: string; message?: string }): Promise<Response> {
  const uid = await getAuthedUid(authHeader)
  if (!uid) return json({ error: 'not_authenticated' }, 401)

  const kind = payload.kind === 'reaction' ? 'reaction' : 'poke'
  const msg = String(payload.message ?? '').trim().slice(0, 120)
  if (!msg) return json({ error: 'empty_message' }, 400)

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

  const res = await pushToUser(admin, {
    ...(row as Pending),
    tag: key,
    url: '/app/partner',
    titleSalt: idSalt(row.id as string),
  })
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