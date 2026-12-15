// NumPy · Serverless App Sync receiver (deploy with --no-verify-jwt).
// Accepts personal x-sync-token (or Bearer npy_...) requests from iOS Apple Shortcuts,
// Android Health Connect webhook bridges, or the in-app "Test connection" button.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const env = (k: string) => (Deno.env.get(k) ?? '').trim()
const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-sync-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

function localDateISO(timeZone: string, offsetDays = 0): string {
  const now = new Date(Date.now() + offsetDays * 86_400_000)
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  } catch {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  }
}

function toNum(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(/,/g, '').trim())
    if (Number.isFinite(n)) return n
  }
  return null
}

function pickNum(obj: Record<string, unknown>, keys: string[]): number | null {
  for (const k of keys) {
    const n = toNum(obj[k])
    if (n !== null) return n
  }
  return null
}

function extractToken(req: Request): string | null {
  const direct = req.headers.get('x-sync-token')?.trim()
  if (direct && direct.startsWith('npy_')) return direct
  const auth = req.headers.get('authorization')?.trim()
  if (auth) {
    const bearer = auth.replace(/^Bearer\s+/i, '').trim()
    if (bearer.startsWith('npy_')) return bearer
  }
  return null
}

interface ParsedMetrics {
  steps: number | null
  workoutMinutes: number | null
  sleepHours: number | null
  heartRate: number | null
  weightKg: number | null
}

function parsePayload(body: Record<string, unknown>): ParsedMetrics {
  let steps = pickNum(body, ['steps', 'step_count', 'stepCount', 'Steps'])
  let workoutMinutes = pickNum(body, ['workout_minutes', 'workoutMinutes', 'exercise_minutes', 'exerciseMinutes', 'active_minutes', 'activeMinutes'])
  if (workoutMinutes === null) {
    const secs = pickNum(body, ['workout_seconds', 'exercise_seconds', 'duration_seconds'])
    if (secs !== null) workoutMinutes = Math.round(secs / 60)
  }
  let sleepHours = pickNum(body, ['sleep_hours', 'sleepHours'])
  if (sleepHours === null) {
    const sleepMins = pickNum(body, ['sleep_minutes', 'sleepMinutes'])
    if (sleepMins !== null) sleepHours = Number((sleepMins / 60).toFixed(2))
  }
  let heartRate = pickNum(body, ['heart_rate', 'heartRate', 'resting_heart_rate', 'bpm'])
  let weightKg = pickNum(body, ['weight_kg', 'weightKg', 'weight'])

  // Also tolerate nested Health Connect record arrays (e.g., { data: [...] } or { records: [...] }).
  const records = Array.isArray(body.records) ? body.records : Array.isArray(body.data) ? body.data : null
  if (records) {
    let stepSum = 0
    let hasSteps = false
    let workoutMinSum = 0
    let hasWorkout = false
    for (const item of records) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      const kind = String(rec.type ?? rec.recordType ?? rec.metric ?? '').toLowerCase()
      const count = pickNum(rec, ['count', 'steps', 'value'])
      if (kind.includes('step') && count !== null) {
        stepSum += count
        hasSteps = true
      } else if ((kind.includes('exercise') || kind.includes('workout')) && count !== null) {
        workoutMinSum += count
        hasWorkout = true
      }
    }
    if (steps === null && hasSteps) steps = Math.round(stepSum)
    if (workoutMinutes === null && hasWorkout) workoutMinutes = Math.round(workoutMinSum)
  }

  return { steps, workoutMinutes, sleepHours, heartRate, weightKg }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  try {
    const rawToken = extractToken(req)
    if (!rawToken) return json({ error: 'missing_sync_token' }, 401)

    const tokenHash = await sha256Hex(rawToken)
    const { data: tokenRow, error: tokenErr } = await admin
      .from('sync_tokens')
      .select('user_id')
      .eq('token_hash', tokenHash)
      .maybeSingle()
    if (tokenErr || !tokenRow) return json({ error: 'invalid_sync_token' }, 401)

    const uid = tokenRow.user_id as string
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    const source = String(body.source ?? 'webhook').trim().slice(0, 40) || 'webhook'

    // Ping mode verifies the key and updates last_synced_at without modifying health logs.
    if (body.ping === true || body.mode === 'ping') {
      await admin
        .from('sync_tokens')
        .update({ last_synced_at: new Date().toISOString(), last_source: source, last_summary: 'Connection verified' })
        .eq('user_id', uid)
      return json({ ok: true, ping: true, summary: 'Connection verified' })
    }

    const { data: profile } = await admin.from('profiles').select('timezone').eq('id', uid).maybeSingle()
    const tz = (profile?.timezone as string | undefined) || 'Asia/Kolkata'
    const today = localDateISO(tz)
    const tomorrow = localDateISO(tz, 1)

    const rawDate = typeof body.date === 'string' ? body.date.trim().slice(0, 10) : ''
    const logDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : today
    if (logDate > tomorrow) return json({ error: 'date_in_future' }, 400)

    const replace = body.replace === true
    const m = parsePayload(body)
    const synced: string[] = []
    const summaryBits: string[] = []

    // Steps (keep the larger value by default so partial background syncs never lower today's count)
    if (m.steps !== null) {
      const stepsVal = Math.round(m.steps)
      if (stepsVal < 0 || stepsVal > 100000) return json({ error: 'steps_out_of_range' }, 400)
      let finalSteps = stepsVal
      if (!replace) {
        const { data: cur } = await admin.from('step_logs').select('steps').eq('user_id', uid).eq('log_date', logDate).maybeSingle()
        if (cur && Number(cur.steps) > finalSteps) finalSteps = Number(cur.steps)
      }
      const { error } = await admin.from('step_logs').upsert({ user_id: uid, log_date: logDate, steps: finalSteps }, { onConflict: 'user_id,log_date' })
      if (error) throw error
      synced.push('steps')
      summaryBits.push(`${finalSteps.toLocaleString('en-IN')} steps`)
    }

    // Weight
    if (m.weightKg !== null) {
      const kg = Number(m.weightKg.toFixed(2))
      if (kg < 30 || kg > 300) return json({ error: 'weight_out_of_range' }, 400)
      const { error } = await admin.from('weight_logs').upsert({ user_id: uid, log_date: logDate, weight_kg: kg }, { onConflict: 'user_id,log_date' })
      if (error) throw error
      synced.push('weight')
      summaryBits.push(`${kg} kg`)
    }

    // Wellness metrics (workouts, sleep, resting heart rate)
    const wellnessRows: { user_id: string; log_date: string; metric: string; value: number }[] = []
    if (m.workoutMinutes !== null) {
      const mins = Math.round(m.workoutMinutes)
      if (mins < 0 || mins > 1440) return json({ error: 'workout_minutes_out_of_range' }, 400)
      wellnessRows.push({ user_id: uid, log_date: logDate, metric: 'workout_minutes', value: mins })
      synced.push('workout_minutes')
      summaryBits.push(`${mins}m workout`)
    }
    if (m.sleepHours !== null) {
      const hrs = Number(m.sleepHours.toFixed(2))
      if (hrs < 0 || hrs > 24) return json({ error: 'sleep_hours_out_of_range' }, 400)
      wellnessRows.push({ user_id: uid, log_date: logDate, metric: 'sleep_hours', value: hrs })
      synced.push('sleep_hours')
      summaryBits.push(`${hrs}h sleep`)
    }
    if (m.heartRate !== null) {
      const hr = Math.round(m.heartRate)
      if (hr < 20 || hr > 250) return json({ error: 'heart_rate_out_of_range' }, 400)
      wellnessRows.push({ user_id: uid, log_date: logDate, metric: 'heart_rate', value: hr })
      synced.push('heart_rate')
      summaryBits.push(`${hr} bpm`)
    }

    if (wellnessRows.length > 0) {
      const { error } = await admin.from('wellness_logs').upsert(wellnessRows, { onConflict: 'user_id,log_date,metric' })
      if (error) throw error
    }

    if (synced.length === 0) {
      return json({ error: 'no_supported_metrics', hint: 'Send steps, workout_minutes, sleep_hours, heart_rate, or weight_kg.' }, 400)
    }

    const summary = summaryBits.join(' · ').slice(0, 160)
    await admin
      .from('sync_tokens')
      .update({ last_synced_at: new Date().toISOString(), last_source: source, last_summary: summary })
      .eq('user_id', uid)

    return json({ ok: true, date: logDate, synced, summary })
  } catch (e) {
    console.error('health-sync error:', e)
    return json({ error: 'server_error' }, 500)
  }
})