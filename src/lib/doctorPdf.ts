import { addDaysISO, todayISO } from '@/lib/dates'
import { supabase } from '@/lib/supabase'

/** Strips emojis/non-Latin1 chars so standard PDF Helvetica never throws an encoding error. */
function pdfSafe(text: string): string {
  return text.replace(/[^\x20-\x7E]/g, '').trim()
}

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null
  return nums.reduce((a, b) => a + b, 0) / nums.length
}

const MOOD_LABELS: Record<number, string> = {
  5: 'Great',
  4: 'Good',
  3: 'Okay',
  2: 'Low',
  1: 'Awful',
}

export async function generateDoctorPdf(uid: string, rangeDays: 30 | 90): Promise<{ bytes: Uint8Array; filename: string }> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')

  const endDate = todayISO()
  const startDate = addDaysISO(endDate, -(rangeDays - 1))

  const [profileRes, goalsRes, sumRes, wellRes, moodRes, periodRes] = await Promise.all([
    supabase.from('profiles').select('name,dob,height_cm,tracks_periods').eq('id', uid).maybeSingle(),
    supabase.from('goals').select('metric,target_value').eq('user_id', uid),
    supabase
      .from('daily_summaries')
      .select('log_date,water_ml,steps,weight_kg')
      .eq('user_id', uid)
      .gte('log_date', startDate)
      .lte('log_date', endDate)
      .order('log_date', { ascending: false }),
    supabase
      .from('wellness_logs')
      .select('log_date,sleep_hours,workout_minutes,caffeine_cups')
      .eq('user_id', uid)
      .gte('log_date', startDate)
      .lte('log_date', endDate),
    supabase
      .from('mood_logs')
      .select('log_date,mood')
      .eq('user_id', uid)
      .gte('log_date', startDate)
      .lte('log_date', endDate),
    supabase
      .from('period_logs')
      .select('log_date,flow,symptoms')
      .eq('user_id', uid)
      .gte('log_date', addDaysISO(endDate, -180))
      .order('log_date', { ascending: false }),
  ])

  const profile = profileRes.data as { name?: string; dob?: string | null; height_cm?: number | null; tracks_periods?: boolean } | null
  const goals = (goalsRes.data ?? []) as { metric: string; target_value: number }[]
  const summaries = (sumRes.data ?? []) as { log_date: string; water_ml: number | null; steps: number | null; weight_kg: number | null }[]
  const wellness = (wellRes.data ?? []) as { log_date: string; sleep_hours: number | null; workout_minutes: number | null; caffeine_cups: number | null }[]
  const moods = (moodRes.data ?? []) as { log_date: string; mood: number }[]
  const periods = (periodRes.data ?? []) as { log_date: string; flow?: string | null; symptoms?: string[] | null }[]

  const wellByDate = new Map(wellness.map((w) => [w.log_date, w]))
  const moodByDate = new Map(moods.map((m) => [m.log_date, m.mood]))

  const waterVals = summaries.map((s) => s.water_ml).filter((v): v is number => (v ?? 0) > 0)
  const stepVals = summaries.map((s) => s.steps).filter((v): v is number => (v ?? 0) > 0)
  const weightVals = summaries.map((s) => s.weight_kg).filter((v): v is number => v !== null && v > 0)
  const sleepVals = wellness.map((w) => w.sleep_hours).filter((v): v is number => v !== null && v > 0)
  const workoutVals = wellness.map((w) => w.workout_minutes).filter((v): v is number => v !== null && v > 0)

  const avgWater = avg(waterVals)
  const avgSteps = avg(stepVals)
  const avgSleep = avg(sleepVals)
  const avgWorkout = avg(workoutVals)
  const latestWeight = weightVals[0] ?? null
  const earliestWeight = weightVals[weightVals.length - 1] ?? null
  const weightDelta = latestWeight !== null && earliestWeight !== null && weightVals.length > 1 ? latestWeight - earliestWeight : null

  const waterGoal = goals.find((g) => g.metric === 'water')?.target_value ?? null
  const stepsGoal = goals.find((g) => g.metric === 'steps')?.target_value ?? null

  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)

  const ink = rgb(0.11, 0.1, 0.29)
  const muted = rgb(0.42, 0.43, 0.52)
  const accent = rgb(0.84, 0.13, 0.29)
  const line = rgb(0.88, 0.89, 0.93)
  const cardBg = rgb(0.97, 0.97, 0.99)

  // ── PAGE 1: Plain-English Snapshot ──
  const p1 = doc.addPage([595.28, 841.89]) // A4
  let y = 790

  p1.drawText('NumPy', { x: 48, y, size: 22, font: bold, color: accent })
  p1.drawText('Personal Health Summary', { x: 132, y: y + 3, size: 16, font: bold, color: ink })
  y -= 20
  p1.drawText(
    pdfSafe(`Patient: ${profile?.name || 'User'}   |   Window: ${startDate} to ${endDate} (${rangeDays} days)   |   Generated: ${endDate}`),
    { x: 48, y, size: 9.5, font, color: muted },
  )
  y -= 14
  p1.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: line })
  y -= 28

  p1.drawText('1. Plain-English Overview', { x: 48, y, size: 13, font: bold, color: ink })
  y -= 20

  const metrics: [string, string, string][] = [
    [
      'Daily Hydration',
      avgWater ? `${Math.round(avgWater).toLocaleString('en-US')} ml / day` : 'No logs',
      waterGoal ? `Target: ${waterGoal.toLocaleString('en-US')} ml (${waterVals.length} days logged)` : `${waterVals.length} days logged`,
    ],
    [
      'Daily Activity',
      avgSteps ? `${Math.round(avgSteps).toLocaleString('en-US')} steps / day` : 'No logs',
      stepsGoal ? `Target: ${stepsGoal.toLocaleString('en-US')} steps (${stepVals.length} days logged)` : `${stepVals.length} days logged`,
    ],
    [
      'Body Weight',
      latestWeight !== null ? `${latestWeight.toFixed(1)} kg (latest)` : 'No logs',
      weightDelta !== null
        ? `Change over window: ${weightDelta >= 0 ? '+' : ''}${weightDelta.toFixed(1)} kg (${weightVals.length} entries)`
        : `${weightVals.length} entries`,
    ],
    [
      'Sleep & Exercise',
      avgSleep ? `${avgSleep.toFixed(1)} hrs sleep / night` : 'No sleep logs',
      avgWorkout ? `Avg active workout: ${Math.round(avgWorkout)} min (${workoutVals.length} sessions)` : 'No workout minutes logged',
    ],
  ]

  for (const [title, primary, sub] of metrics) {
    p1.drawRectangle({ x: 48, y: y - 44, width: 499, height: 50, color: cardBg, borderColor: line, borderWidth: 0.75 })
    p1.drawText(title, { x: 62, y: y - 14, size: 10, font: bold, color: muted })
    p1.drawText(pdfSafe(primary), { x: 62, y: y - 32, size: 13, font: bold, color: ink })
    p1.drawText(pdfSafe(sub), { x: 270, y: y - 30, size: 9.5, font, color: muted })
    y -= 62
  }

  y -= 10
  p1.drawText('2. Mood & Wellbeing Distribution', { x: 48, y, size: 13, font: bold, color: ink })
  y -= 20

  const moodCounts = [5, 4, 3, 2, 1].map((m) => ({
    label: MOOD_LABELS[m],
    count: moods.filter((x) => x.mood === m).length,
  }))
  const moodLine =
    moods.length > 0
      ? moodCounts.map((m) => `${m.label}: ${m.count}`).join('   |   ')
      : 'No mood entries logged during this period.'
  p1.drawText(moodLine, { x: 48, y, size: 10.5, font, color: ink })

  y -= 36
  p1.drawText('3. Profile Baseline', { x: 48, y, size: 13, font: bold, color: ink })
  y -= 18
  const baseline = [
    profile?.dob ? `Date of birth: ${profile.dob}` : null,
    profile?.height_cm ? `Height: ${profile.height_cm} cm` : null,
    `Logged days in window: ${summaries.length} / ${rangeDays}`,
  ]
    .filter(Boolean)
    .join('   |   ')
  p1.drawText(pdfSafe(baseline), { x: 48, y, size: 10, font, color: muted })

  p1.drawText(
    'Self-reported personal wellness summary generated by NumPy. Informational only; not a medical diagnosis.',
    { x: 48, y: 36, size: 8.5, font, color: muted },
  )

  // ── PAGE 2: Doctor Clinical Log ──
  const p2 = doc.addPage([595.28, 841.89])
  y = 790

  p2.drawText('NumPy · Clinical Data Log', { x: 48, y, size: 16, font: bold, color: ink })
  y -= 18
  p2.drawText(pdfSafe(`Patient: ${profile?.name || 'User'}   |   Recent daily records (${startDate} to ${endDate})`), {
    x: 48,
    y,
    size: 9.5,
    font,
    color: muted,
  })
  y -= 14
  p2.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: line })
  y -= 24

  // Table header
  const cols = [
    { label: 'Date', x: 48 },
    { label: 'Weight (kg)', x: 145 },
    { label: 'Water (ml)', x: 235 },
    { label: 'Steps', x: 325 },
    { label: 'Sleep (h)', x: 410 },
    { label: 'Mood', x: 485 },
  ]
  for (const c of cols) p2.drawText(c.label, { x: c.x, y, size: 9.5, font: bold, color: ink })
  y -= 8
  p2.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 0.75, color: line })
  y -= 15

  const rows = summaries.slice(0, 26)
  if (rows.length === 0) {
    p2.drawText('No daily logs recorded in this date range.', { x: 48, y, size: 10, font, color: muted })
    y -= 20
  } else {
    for (const r of rows) {
      const w = wellByDate.get(r.log_date)
      const moodNum = moodByDate.get(r.log_date)
      p2.drawText(r.log_date, { x: 48, y, size: 9.5, font, color: ink })
      p2.drawText(r.weight_kg !== null ? r.weight_kg.toFixed(1) : '-', { x: 145, y, size: 9.5, font, color: ink })
      p2.drawText(r.water_ml ? String(r.water_ml) : '-', { x: 235, y, size: 9.5, font, color: ink })
      p2.drawText(r.steps ? r.steps.toLocaleString('en-US') : '-', { x: 325, y, size: 9.5, font, color: ink })
      p2.drawText(w?.sleep_hours ? w.sleep_hours.toFixed(1) : '-', { x: 410, y, size: 9.5, font, color: ink })
      p2.drawText(moodNum ? MOOD_LABELS[moodNum] ?? String(moodNum) : '-', { x: 485, y, size: 9.5, font, color: ink })
      y -= 17
    }
  }

  // Optional Cycle Log (only if user tracks periods or has entries)
  if (profile?.tracks_periods || periods.length > 0) {
    y -= 16
    p2.drawText('Menstrual Cycle Log (Last 180 Days)', { x: 48, y, size: 12, font: bold, color: ink })
    y -= 16
    if (periods.length === 0) {
      p2.drawText('Period tracking enabled; no entries logged in the last 180 days.', { x: 48, y, size: 9.5, font, color: muted })
    } else {
      for (const p of periods.slice(0, 8)) {
        const flow = p.flow ? `Flow: ${p.flow}` : 'Logged'
        const sym = p.symptoms && p.symptoms.length > 0 ? ` · Symptoms: ${p.symptoms.join(', ')}` : ''
        p2.drawText(pdfSafe(`${p.log_date}  —  ${flow}${sym}`), { x: 48, y, size: 9.5, font, color: ink })
        y -= 15
      }
    }
  }

  p2.drawText(
    'Page 2 of 2 · Self-reported wellness log for clinician review. Not a diagnostic record.',
    { x: 48, y: 36, size: 8.5, font, color: muted },
  )

  const bytes = await doc.save()
  return { bytes, filename: `numpy-health-report-${rangeDays}d-${endDate}.pdf` }
}

/** Shares natively on mobile (WhatsApp / Mail / Drive) or falls back to direct file download. */
export async function shareOrDownloadPdf(bytes: Uint8Array, filename: string): Promise<'shared' | 'downloaded'> {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' })
  const file = new File([blob], filename, { type: 'application/pdf' })

  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'NumPy Health Summary' })
      return 'shared'
    } catch (e) {
      // If user dismissed share sheet, don't force a duplicate download
      if (e instanceof DOMException && e.name === 'AbortError') return 'shared'
    }
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}