import { addDaysISO, todayISO } from '@/lib/dates'
import { supabase } from '@/lib/supabase'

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
  const reportId = `NPY-${endDate.replace(/-/g, '')}-${rangeDays}D`
  const year = new Date().getFullYear()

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
  doc.setTitle(`NumPy Personal Health Report (${rangeDays} Days)`)
  doc.setAuthor('NumPy · Kevin Makwana')
  doc.setSubject('Self-reported personal wellness summary')

  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)

  const W = 595.28
  const H = 841.89
  const M = 44

  const navy = rgb(0.11, 0.1, 0.29)
  const crimson = rgb(0.84, 0.13, 0.29)
  const ink = rgb(0.12, 0.13, 0.22)
  const muted = rgb(0.42, 0.44, 0.52)
  const border = rgb(0.86, 0.88, 0.92)
  const surface = rgb(0.97, 0.97, 0.99)
  const zebra = rgb(0.95, 0.96, 0.98)
  const white = rgb(1, 1, 1)

  const drawRight = (page: ReturnType<typeof doc.addPage>, text: string, rightX: number, y: number, size: number, f = font, color = ink) => {
    const safe = pdfSafe(text)
    const tw = f.widthOfTextAtSize(safe, size)
    page.drawText(safe, { x: rightX - tw, y, size, font: f, color })
  }

  const drawHeader = (page: ReturnType<typeof doc.addPage>, subtitle: string) => {
    // Top navy banner
    page.drawRectangle({ x: 0, y: H - 78, width: W, height: 78, color: navy })
    // Crimson accent bar
    page.drawRectangle({ x: 0, y: H - 82, width: W, height: 4, color: crimson })
    // Brand emblem (clean medical plus inside rounded badge)
    page.drawRectangle({ x: M, y: H - 56, width: 32, height: 32, color: crimson })
    page.drawRectangle({ x: M + 13, y: H - 48, width: 6, height: 16, color: white })
    page.drawRectangle({ x: M + 8, y: H - 43, width: 16, height: 6, color: white })

    page.drawText('NumPy', { x: M + 42, y: H - 38, size: 18, font: bold, color: white })
    page.drawText(pdfSafe(subtitle), { x: M + 42, y: H - 54, size: 9.5, font, color: rgb(0.78, 0.8, 0.9) })

    drawRight(page, `REPORT ID: ${reportId}`, W - M, H - 36, 8.5, bold, rgb(0.85, 0.87, 0.95))
    drawRight(page, `Generated: ${endDate}`, W - M, H - 51, 8.5, font, rgb(0.75, 0.77, 0.88))
  }

  const drawFooter = (page: ReturnType<typeof doc.addPage>, pageNum: number, totalPages: number) => {
    page.drawLine({ start: { x: M, y: 50 }, end: { x: W - M, y: 50 }, thickness: 0.75, color: border })
    page.drawText(
      'Self-reported personal wellness log for informational & clinician review. Not a medical diagnosis.',
      { x: M, y: 36, size: 7.5, font, color: muted },
    )
    page.drawText(
      pdfSafe(`© ${year} Kevin Makwana · NumPy Health Tracking. All rights reserved.`),
      { x: M, y: 24, size: 7.5, font: bold, color: muted },
    )
    drawRight(page, `Page ${pageNum} of ${totalPages}`, W - M, 24, 8, bold, muted)
  }

  // ── PAGE 1: Executive Wellness Summary ──
  const p1 = doc.addPage([W, H])
  drawHeader(p1, 'PERSONAL HEALTH & WELLNESS SUMMARY')

  let y = H - 108

  // Patient Information Box
  p1.drawRectangle({ x: M, y: y - 58, width: W - M * 2, height: 64, color: surface, borderColor: border, borderWidth: 0.75 })
  p1.drawText('PATIENT INFORMATION', { x: M + 14, y: y - 12, size: 8, font: bold, color: crimson })

  p1.drawText('Name:', { x: M + 14, y: y - 30, size: 9, font: bold, color: muted })
  p1.drawText(pdfSafe(profile?.name || 'User'), { x: M + 56, y: y - 30, size: 9.5, font: bold, color: ink })
  p1.drawText('DOB:', { x: M + 14, y: y - 46, size: 9, font: bold, color: muted })
  p1.drawText(pdfSafe(profile?.dob || 'Not set'), { x: M + 56, y: y - 46, size: 9.5, font, color: ink })

  const midX = W / 2 + 10
  p1.drawText('Window:', { x: midX, y: y - 30, size: 9, font: bold, color: muted })
  p1.drawText(pdfSafe(`${startDate} to ${endDate} (${rangeDays}d)`), { x: midX + 52, y: y - 30, size: 9.5, font, color: ink })
  p1.drawText('Height / Logs:', { x: midX, y: y - 46, size: 9, font: bold, color: muted })
  p1.drawText(pdfSafe(`${profile?.height_cm ? `${profile.height_cm} cm` : '-'}  |  ${summaries.length}/${rangeDays} active days`), {
    x: midX + 70,
    y: y - 46,
    size: 9.5,
    font,
    color: ink,
  })

  y -= 86

  // Section 1: 2x2 KPI Grid
  p1.drawText('1. KEY WELLNESS METRICS', { x: M, y, size: 10.5, font: bold, color: navy })
  y -= 14

  const cards: [string, string, string][] = [
    [
      'DAILY HYDRATION',
      avgWater ? `${Math.round(avgWater).toLocaleString('en-US')} ml / day` : 'No logs',
      waterGoal ? `Goal: ${waterGoal.toLocaleString('en-US')} ml  (${waterVals.length}d logged)` : `${waterVals.length} days logged`,
    ],
    [
      'DAILY ACTIVITY',
      avgSteps ? `${Math.round(avgSteps).toLocaleString('en-US')} steps / day` : 'No logs',
      stepsGoal ? `Goal: ${stepsGoal.toLocaleString('en-US')} steps  (${stepVals.length}d logged)` : `${stepVals.length} days logged`,
    ],
    [
      'BODY WEIGHT',
      latestWeight !== null ? `${latestWeight.toFixed(1)} kg` : 'No logs',
      weightDelta !== null
        ? `Window change: ${weightDelta >= 0 ? '+' : ''}${weightDelta.toFixed(1)} kg (${weightVals.length} entries)`
        : `${weightVals.length} entries logged`,
    ],
    [
      'SLEEP & WORKOUTS',
      avgSleep ? `${avgSleep.toFixed(1)} hrs / night` : 'No sleep logs',
      avgWorkout ? `Avg workout: ${Math.round(avgWorkout)} min (${workoutVals.length} sessions)` : 'No workout minutes logged',
    ],
  ]

  const gap = 14
  const cardW = (W - M * 2 - gap) / 2
  const cardH = 74

  cards.forEach(([label, value, sub], idx) => {
    const col = idx % 2
    const row = Math.floor(idx / 2)
    const cx = M + col * (cardW + gap)
    const cy = y - row * (cardH + gap) - cardH

    p1.drawRectangle({ x: cx, y: cy, width: cardW, height: cardH, color: surface, borderColor: border, borderWidth: 0.75 })
    p1.drawRectangle({ x: cx, y: cy + cardH - 3, width: cardW, height: 3, color: col === 0 ? navy : crimson })
    p1.drawText(label, { x: cx + 14, y: cy + cardH - 20, size: 8, font: bold, color: muted })
    p1.drawText(pdfSafe(value), { x: cx + 14, y: cy + cardH - 42, size: 15, font: bold, color: ink })
    p1.drawText(pdfSafe(sub), { x: cx + 14, y: cy + 14, size: 8.5, font, color: muted })
  })

  y -= cardH * 2 + gap + 32

  // Section 2: Mood Distribution
  p1.drawText('2. MOOD & WELLBEING DISTRIBUTION', { x: M, y, size: 10.5, font: bold, color: navy })
  y -= 16

  p1.drawRectangle({ x: M, y: y - 54, width: W - M * 2, height: 58, color: surface, borderColor: border, borderWidth: 0.75 })
  const moodCounts = [5, 4, 3, 2, 1].map((m) => ({
    label: MOOD_LABELS[m],
    count: moods.filter((x) => x.mood === m).length,
  }))

  const slotW = (W - M * 2) / 5
  moodCounts.forEach((m, i) => {
    const sx = M + i * slotW + 16
    p1.drawText(m.label.toUpperCase(), { x: sx, y: y - 16, size: 8, font: bold, color: muted })
    p1.drawText(`${m.count} ${m.count === 1 ? 'day' : 'days'}`, { x: sx, y: y - 38, size: 12, font: bold, color: m.count > 0 ? ink : muted })
  })

  drawFooter(p1, 1, 2)

  // ── PAGE 2: Clinical Data Log ──
  const p2 = doc.addPage([W, H])
  drawHeader(p2, 'CLINICAL DAILY LOG & CYCLE HISTORY')

  y = H - 108
  p2.drawText(`DAILY RECORDS (${startDate} TO ${endDate})`, { x: M, y, size: 10.5, font: bold, color: navy })
  y -= 14

  // Table header band
  p2.drawRectangle({ x: M, y: y - 22, width: W - M * 2, height: 22, color: navy })
  p2.drawText('Date', { x: M + 10, y: y - 15, size: 8.5, font: bold, color: white })
  drawRight(p2, 'Weight (kg)', M + 170, y - 15, 8.5, bold, white)
  drawRight(p2, 'Water (ml)', M + 260, y - 15, 8.5, bold, white)
  drawRight(p2, 'Steps', M + 350, y - 15, 8.5, bold, white)
  drawRight(p2, 'Sleep (h)', M + 425, y - 15, 8.5, bold, white)
  drawRight(p2, 'Mood', W - M - 10, y - 15, 8.5, bold, white)
  y -= 22

  const rows = summaries.slice(0, 24)
  if (rows.length === 0) {
    p2.drawText('No daily logs recorded in this date range.', { x: M + 10, y: y - 20, size: 9.5, font, color: muted })
    y -= 30
  } else {
    rows.forEach((r, idx) => {
      const rowH = 19
      if (idx % 2 === 1) {
        p2.drawRectangle({ x: M, y: y - rowH, width: W - M * 2, height: rowH, color: zebra })
      }
      const ty = y - 13
      const w = wellByDate.get(r.log_date)
      const moodNum = moodByDate.get(r.log_date)

      p2.drawText(r.log_date, { x: M + 10, y: ty, size: 8.5, font, color: ink })
      drawRight(p2, r.weight_kg !== null ? r.weight_kg.toFixed(1) : '-', M + 170, ty, 8.5)
      drawRight(p2, r.water_ml ? r.water_ml.toLocaleString('en-US') : '-', M + 260, ty, 8.5)
      drawRight(p2, r.steps ? r.steps.toLocaleString('en-US') : '-', M + 350, ty, 8.5)
      drawRight(p2, w?.sleep_hours ? w.sleep_hours.toFixed(1) : '-', M + 425, ty, 8.5)
      drawRight(p2, moodNum ? MOOD_LABELS[moodNum] ?? '-' : '-', W - M - 10, ty, 8.5, moodNum ? bold : font)
      y -= rowH
    })
  }

  p2.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.75, color: border })

  // Cycle summary box (only if user tracks periods or has entries)
  if (profile?.tracks_periods || periods.length > 0) {
    y -= 26
    p2.drawText('MENSTRUAL CYCLE LOG (LAST 180 DAYS)', { x: M, y, size: 10, font: bold, color: navy })
    y -= 12
    const boxH = Math.max(38, Math.min(periods.length, 6) * 16 + 20)
    p2.drawRectangle({ x: M, y: y - boxH, width: W - M * 2, height: boxH, color: surface, borderColor: border, borderWidth: 0.75 })
    if (periods.length === 0) {
      p2.drawText('Period tracking enabled; no cycle entries logged in the last 180 days.', { x: M + 12, y: y - 22, size: 9, font, color: muted })
    } else {
      let py = y - 18
      for (const p of periods.slice(0, 6)) {
        const flow = p.flow ? `Flow: ${p.flow}` : 'Logged'
        const sym = p.symptoms && p.symptoms.length > 0 ? `  |  Symptoms: ${p.symptoms.join(', ')}` : ''
        p2.drawText(pdfSafe(`${p.log_date}   -   ${flow}${sym}`), { x: M + 12, y: py, size: 8.5, font, color: ink })
        py -= 15
      }
    }
  }

  drawFooter(p2, 2, 2)

  const bytes = await doc.save()
  return { bytes, filename: `numpy-health-report-${rangeDays}d-${endDate}.pdf` }
}

export async function shareOrDownloadPdf(bytes: Uint8Array, filename: string): Promise<'shared' | 'downloaded'> {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' })
  const file = new File([blob], filename, { type: 'application/pdf' })

  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'NumPy Health Summary' })
      return 'shared'
    } catch (e) {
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