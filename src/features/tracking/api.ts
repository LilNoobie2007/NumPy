import { useCallback, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/app/AuthProvider'
import { useToast } from '@/components/Toast'
import { addDaysISO, minISO, todayISO } from '@/lib/dates'
import type { Flow, MealType } from '@/lib/metrics'
import { MOOD_TAGS } from '@/lib/metrics'
import { cleanText } from '@/lib/sanitize'
import { pendingCount } from '@/lib/offline/store'
import { supabase } from '@/lib/supabase'

// Every query below filters by user_id on purpose. Once partners are linked, row security also lets
// you read your partner's rows, so an unfiltered select would mix the two people's data together.

export interface Goals {
  water?: number
  steps?: number
  weight?: { target: number; start: number }
}

export interface WaterEntry {
  id: string
  amount_ml: number
}
export interface FoodEntry {
  id: string
  meal_type: MealType
  ate: boolean
  note: string | null
}
export interface MoodEntry {
  mood: number
  tags: string[]
  note: string | null
}
export interface PeriodRow {
  id: string
  start_date: string
  end_date: string | null
  ovulation_date: string | null
  flow: Flow | null
  symptoms: string[]
}
export interface DayData {
  date: string
  weightKg: number | null
  waterMl: number
  waterEntries: WaterEntry[]
  steps: number | null
  mood: MoodEntry | null
  food: FoodEntry[]
  wellness: Record<string, number>
}
export interface HistoryDay {
  date: string
  water_ml: number
  steps: number | null
  weight_kg: number | null
}

export function useUserId(): string {
  const { session } = useAuth()
  return session?.user.id ?? ''
}

export const useGoals = () => useGoalsOf(useUserId())

/** Goals for any user id: your own, or your partner's (only the ones they share with you). */
export function useGoalsOf(uid: string, refetchInterval?: number) {
  return useQuery({
    queryKey: ['goals', uid],
    enabled: Boolean(uid),
    refetchInterval,
    queryFn: async (): Promise<Goals> => {
      const { data, error } = await supabase
        .from('goals')
        .select('metric,target_value,start_value')
        .eq('user_id', uid)
      if (error) throw error
      const goals: Goals = {}
      for (const r of data ?? []) {
        if (r.metric === 'water') goals.water = Number(r.target_value)
        else if (r.metric === 'steps') goals.steps = Number(r.target_value)
        else if (r.metric === 'weight') goals.weight = { target: Number(r.target_value), start: Number(r.start_value) }
      }
      return goals
    },
  })
}

/** The most recent weight logged on or before `date`. Drives the weight ring. */
export const useLatestWeight = (date: string) => useLatestWeightOf(useUserId(), date)

export function useLatestWeightOf(uid: string, date: string, refetchInterval?: number) {
  return useQuery({
    queryKey: ['latestWeight', uid, date],
    enabled: Boolean(uid),
    refetchInterval,
    queryFn: async (): Promise<{ log_date: string; weight_kg: number } | null> => {
      const { data, error } = await supabase
        .from('weight_logs')
        .select('log_date,weight_kg')
        .eq('user_id', uid)
        .lte('log_date', date)
        .order('log_date', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data ? { log_date: data.log_date as string, weight_kg: Number(data.weight_kg) } : null
    },
  })
}

export const useDay = (date: string) => useDayOf(useUserId(), date)

export function useDayOf(uid: string, date: string, refetchInterval?: number) {
  return useQuery({
    queryKey: ['day', uid, date],
    enabled: Boolean(uid),
    refetchInterval,
    queryFn: async (): Promise<DayData> => {
      const own = (table: string, columns: string) =>
        supabase.from(table).select(columns).eq('user_id', uid).eq('log_date', date)

      const [weight, water, steps, mood, food, wellness] = await Promise.all([
        supabase.from('weight_logs').select('weight_kg').eq('user_id', uid).eq('log_date', date).maybeSingle(),
        supabase.from('water_logs').select('id,amount_ml').eq('user_id', uid).eq('log_date', date).order('logged_at', { ascending: true }),
        supabase.from('step_logs').select('steps').eq('user_id', uid).eq('log_date', date).maybeSingle(),
        supabase.from('mood_logs').select('mood,tags,note').eq('user_id', uid).eq('log_date', date).maybeSingle(),
        supabase.from('food_logs').select('id,meal_type,ate,note').eq('user_id', uid).eq('log_date', date).order('logged_at', { ascending: true }),
        supabase.from('wellness_logs').select('metric,value').eq('user_id', uid).eq('log_date', date),
      ])
      for (const r of [weight, water, steps, mood, food, wellness]) if (r.error) throw r.error

      const waterEntries = ((water.data ?? []) as WaterEntry[]).map((w) => ({ id: w.id, amount_ml: Number(w.amount_ml) }))
      const wellnessMap: Record<string, number> = {}
      for (const w of (wellness.data ?? []) as { metric: string; value: number }[]) wellnessMap[w.metric] = Number(w.value)

      return {
        date,
        weightKg: weight.data ? Number((weight.data as { weight_kg: number }).weight_kg) : null,
        waterMl: waterEntries.reduce((sum, w) => sum + w.amount_ml, 0),
        waterEntries,
        steps: steps.data ? Number((steps.data as { steps: number }).steps) : null,
        mood: (mood.data as MoodEntry | null) ?? null,
        food: (food.data ?? []) as FoodEntry[],
        wellness: wellnessMap,
      }
    },
  })
}

export const usePeriods = (enabled: boolean) => usePeriodsOf(useUserId(), enabled)

export function usePeriodsOf(uid: string, enabled: boolean, refetchInterval?: number) {
  return useQuery({
    queryKey: ['periods', uid],
    enabled: Boolean(uid) && enabled,
    refetchInterval,
    queryFn: async (): Promise<PeriodRow[]> => {
      const { data, error } = await supabase
        .from('period_logs')
        .select('id,start_date,end_date,ovulation_date,flow,symptoms')
        .eq('user_id', uid)
        .order('start_date', { ascending: false })
        .limit(24)
      if (error) throw error
      return (data ?? []) as PeriodRow[]
    },
  })
}

/** The last `days` days of water, steps and weight (one row per day, from the daily_summaries view), plus mood. */
export function useHistory(days = 60) {
  const uid = useUserId()
  const today = todayISO()
  return useQuery({
    queryKey: ['history', uid, days, today],
    enabled: Boolean(uid),
    queryFn: async () => {
      const from = addDaysISO(today, -(days - 1))
      const [summary, mood] = await Promise.all([
        supabase
          .from('daily_summaries')
          .select('log_date,water_ml,steps,weight_kg')
          .eq('user_id', uid)
          .gte('log_date', from)
          .order('log_date', { ascending: true }),
        supabase.from('mood_logs').select('log_date,mood').eq('user_id', uid).gte('log_date', from).order('log_date', { ascending: true }),
      ])
      if (summary.error) throw summary.error
      if (mood.error) throw mood.error
      return {
        days: ((summary.data ?? []) as { log_date: string; water_ml: number; steps: number | null; weight_kg: number | null }[]).map(
          (r): HistoryDay => ({
            date: r.log_date,
            water_ml: Number(r.water_ml ?? 0),
            steps: r.steps === null ? null : Number(r.steps),
            weight_kg: r.weight_kg === null ? null : Number(r.weight_kg),
          }),
        ),
        moods: ((mood.data ?? []) as { log_date: string; mood: number }[]).map((m) => ({ date: m.log_date, mood: Number(m.mood) })),
      }
    },
  })
}

type Outcome = { error: { message: string } | null }

function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : ''
  if (msg.includes('date_in_future')) return "You can't log a day that hasn't happened yet."
  if (msg.includes('duplicate') || msg.includes('unique')) return 'That is already logged.'
  return "Couldn't save that. Check your connection and try again."
}

/**
 * Everything a person can change about one day's log. Each action returns true when it saved.
 *
 * Every change is shown on screen straight away. Online, the screen then reloads from the server
 * (which also undoes the change if the server refused it). Offline, the write waits in the outbox
 * (lib/offline) and the on-screen change stays until it syncs. New rows get their id here, on the
 * device, so a change can refer to a row that hasn't reached the server yet.
 */
export function useActions(date: string) {
  const uid = useUserId()
  const qc = useQueryClient()
  const toast = useToast()

  const refresh = useCallback(async () => {
    // While changes are waiting to sync, a reload would bring back the old server copy and make
    // them look lost. The sync reloads everything once it is done.
    if (pendingCount() > 0) return
    await Promise.all(['day', 'history', 'latestWeight', 'periods', 'calendar'].map((k) => qc.invalidateQueries({ queryKey: [k, uid] })))
  }, [qc, uid])

  const run = useCallback(
    async (job: () => PromiseLike<Outcome>): Promise<boolean> => {
      try {
        const { error } = await job()
        if (error) throw new Error(error.message)
        await refresh()
        return true
      } catch (e) {
        toast.show(friendlyError(e), 'error')
        await refresh() // also rolls back any optimistic change
        return false
      }
    },
    [refresh, toast],
  )

  return useMemo(() => {
    const dayKey = ['day', uid, date]
    const patchDay = (fn: (d: DayData) => DayData) => qc.setQueryData<DayData>(dayKey, (old) => (old ? fn(old) : old))
    const patchPeriods = (fn: (rows: PeriodRow[]) => PeriodRow[]) => qc.setQueryData<PeriodRow[]>(['periods', uid], (old) => (old ? fn(old) : old))
    const sumWater = (entries: WaterEntry[]) => entries.reduce((sum, w) => sum + w.amount_ml, 0)

    return {
      // ── water ──
      addWater: async (ml: number) => {
        const id = crypto.randomUUID()
        patchDay((d) => ({ ...d, waterMl: d.waterMl + ml, waterEntries: [...d.waterEntries, { id, amount_ml: ml }] }))
        return run(() => supabase.from('water_logs').insert({ id, user_id: uid, log_date: date, amount_ml: ml }))
      },
      undoWater: async (id: string) => {
        patchDay((d) => {
          const entries = d.waterEntries.filter((w) => w.id !== id)
          return { ...d, waterEntries: entries, waterMl: sumWater(entries) }
        })
        return run(() => supabase.from('water_logs').delete().eq('id', id).eq('user_id', uid))
      },

      // ── steps and weight (one value per day, saving again replaces it) ──
      setSteps: (steps: number) => {
        patchDay((d) => ({ ...d, steps }))
        return run(() => supabase.from('step_logs').upsert({ user_id: uid, log_date: date, steps }, { onConflict: 'user_id,log_date' }))
      },
      setWeight: (kg: number) => {
        patchDay((d) => ({ ...d, weightKg: kg }))
        qc.setQueryData(['latestWeight', uid, date], { log_date: date, weight_kg: kg })
        return run(() => supabase.from('weight_logs').upsert({ user_id: uid, log_date: date, weight_kg: kg }, { onConflict: 'user_id,log_date' }))
      },

      // ── mood ──
      setMood: (v: { mood: number; tags: string[]; note: string | null }) => {
        const allowed = new Set<string>(MOOD_TAGS)
        const tags = [...new Set(v.tags)].filter((t) => allowed.has(t)).slice(0, 8)
        const note = v.note ? cleanText(v.note, 280) || null : null
        patchDay((d) => ({ ...d, mood: { mood: v.mood, tags, note } }))
        return run(() =>
          supabase.from('mood_logs').upsert({ user_id: uid, log_date: date, mood: v.mood, tags, note }, { onConflict: 'user_id,log_date' }),
        )
      },
      clearMood: () => {
        patchDay((d) => ({ ...d, mood: null }))
        return run(() => supabase.from('mood_logs').delete().eq('user_id', uid).eq('log_date', date))
      },

      // ── food ──
      setMeal: (a: { meal: MealType; ate: boolean; note?: string | null; existingId?: string }) => {
        const note = a.ate && a.note ? cleanText(a.note, 140) || null : null
        if (a.existingId) {
          const existing = a.existingId
          patchDay((d) => ({ ...d, food: d.food.map((f) => (f.id === existing ? { ...f, ate: a.ate, note } : f)) }))
          return run(() => supabase.from('food_logs').update({ ate: a.ate, note }).eq('id', existing).eq('user_id', uid))
        }
        const id = crypto.randomUUID()
        patchDay((d) => ({ ...d, food: [...d.food, { id, meal_type: a.meal, ate: a.ate, note }] }))
        return run(() => supabase.from('food_logs').insert({ id, user_id: uid, log_date: date, meal_type: a.meal, ate: a.ate, note }))
      },
      addSnack: (text: string) => {
        const id = crypto.randomUUID()
        const note = cleanText(text, 140) || null
        patchDay((d) => ({ ...d, food: [...d.food, { id, meal_type: 'snack', ate: true, note }] }))
        return run(() => supabase.from('food_logs').insert({ id, user_id: uid, log_date: date, meal_type: 'snack', ate: true, note }))
      },
      removeFood: (id: string) => {
        patchDay((d) => ({ ...d, food: d.food.filter((f) => f.id !== id) }))
        return run(() => supabase.from('food_logs').delete().eq('id', id).eq('user_id', uid))
      },

      // ── periods ──
      startPeriod: (a: { start: string; flow: Flow | null; symptoms: string[]; ovulationDate?: string | null }) => {
        const id = crypto.randomUUID()
        const symptoms = a.symptoms.slice(0, 12)
        const ovulation_date = a.ovulationDate || null
        patchPeriods((rows) =>
          [{ id, start_date: a.start, end_date: null, ovulation_date, flow: a.flow, symptoms }, ...rows].sort((x, y) =>
            y.start_date.localeCompare(x.start_date),
          ),
        )
        return run(() =>
          supabase.from('period_logs').insert({ id, user_id: uid, start_date: a.start, ovulation_date, flow: a.flow, symptoms }),
        )
      },
      logPastPeriod: (a: { start: string; end: string; ovulationDate?: string | null; flow: Flow | null; symptoms: string[] }) => {
        const id = crypto.randomUUID()
        const symptoms = a.symptoms.slice(0, 12)
        const ovulation_date = a.ovulationDate || null
        patchPeriods((rows) =>
          [{ id, start_date: a.start, end_date: a.end, ovulation_date, flow: a.flow, symptoms }, ...rows].sort((x, y) =>
            y.start_date.localeCompare(x.start_date),
          ),
        )
        return run(() =>
          supabase
            .from('period_logs')
            .insert({ id, user_id: uid, start_date: a.start, end_date: a.end, ovulation_date, flow: a.flow, symptoms }),
        )
      },
      updatePeriod: (id: string, a: { flow: Flow | null; symptoms: string[]; ovulationDate?: string | null; endDate?: string | null }) => {
        const symptoms = a.symptoms.slice(0, 12)
        const patch: Record<string, unknown> = { flow: a.flow, symptoms }
        if (a.ovulationDate !== undefined) patch.ovulation_date = a.ovulationDate
        if (a.endDate !== undefined) patch.end_date = a.endDate
        patchPeriods((rows) =>
          rows.map((r) =>
            r.id === id
              ? {
                  ...r,
                  flow: a.flow,
                  symptoms,
                  ovulation_date: a.ovulationDate !== undefined ? a.ovulationDate : r.ovulation_date,
                  end_date: a.endDate !== undefined ? a.endDate : r.end_date,
                }
              : r,
          ),
        )
        return run(() => supabase.from('period_logs').update(patch).eq('id', id).eq('user_id', uid))
      },
      deletePeriod: (id: string) => {
        patchPeriods((rows) => rows.filter((r) => r.id !== id))
        return run(() => supabase.from('period_logs').delete().eq('id', id).eq('user_id', uid))
      },
      // The database caps a period at 15 days, so a forgotten one ends at day 15 at the latest.
      endPeriod: (id: string, start: string) => {
        const end = minISO(todayISO(), addDaysISO(start, 14))
        patchPeriods((rows) => rows.map((r) => (r.id === id ? { ...r, end_date: end } : r)))
        return run(() => supabase.from('period_logs').update({ end_date: end }).eq('id', id).eq('user_id', uid))
      },
      // ── extra wellness metrics: a number saves it, null removes it ──
      saveWellness: (changes: Record<string, number | null>) => {
        const upserts = Object.entries(changes)
          .filter((e): e is [string, number] => e[1] !== null)
          .map(([metric, value]) => ({ user_id: uid, log_date: date, metric, value }))
        const removals = Object.entries(changes)
          .filter(([, v]) => v === null)
          .map(([m]) => m)
        patchDay((d) => {
          const wellness = { ...d.wellness }
          for (const u of upserts) wellness[u.metric] = u.value
          for (const m of removals) delete wellness[m]
          return { ...d, wellness }
        })
        return run(async () => {
          if (upserts.length) {
            const r = await supabase.from('wellness_logs').upsert(upserts, { onConflict: 'user_id,log_date,metric' })
            if (r.error) return r
          }
          if (removals.length) {
            const r = await supabase.from('wellness_logs').delete().eq('user_id', uid).eq('log_date', date).in('metric', removals)
            if (r.error) return r
          }
          return { error: null }
        })
      },
    }
  }, [uid, date, qc, run])
}

export type Actions = ReturnType<typeof useActions>
