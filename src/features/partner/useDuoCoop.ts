import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/Toast'
import { addDaysISO, todayISO } from '@/lib/dates'
import { hapticTap } from '@/lib/haptics'
import { streak } from '@/lib/progress'
import { supabase } from '@/lib/supabase'
import { useUserId } from '@/features/tracking/api'

export type CoopMetric = 'water' | 'steps' | 'habits'

export interface CoopChallenge {
  id: string
  partnership_id: string
  created_by: string
  metric: CoopMetric
  title: string
  duration_days: 5 | 7
  target_hits: number
  start_date: string
  end_date: string
  status: 'active' | 'completed' | 'cancelled'
}

export interface CoopProgress {
  challenge: CoopChallenge
  myHits: number
  partnerHits: number
  totalHits: number
  completed: boolean
  daysLeft: number
}

/** Shared Duo Streak: consecutive days where both partners logged a core metric or took a Rest Day. */
export function useDuoStreak(partnerId: string) {
  const uid = useUserId()
  const today = todayISO()
  const from = addDaysISO(today, -30)

  return useQuery({
    queryKey: ['duoStreak', uid, partnerId, today],
    enabled: Boolean(uid && partnerId),
    refetchInterval: 60_000,
    queryFn: async (): Promise<number> => {
      const [mySum, pSum, myRest, pRest] = await Promise.all([
        supabase.from('daily_summaries').select('log_date,water_ml,steps,weight_kg').eq('user_id', uid).gte('log_date', from),
        supabase.from('daily_summaries').select('log_date,water_ml,steps,weight_kg').eq('user_id', partnerId).gte('log_date', from),
        supabase.from('rest_days').select('log_date').eq('user_id', uid).gte('log_date', from),
        supabase.from('rest_days').select('log_date').eq('user_id', partnerId).gte('log_date', from),
      ])

      const activeSet = (
        rows: { log_date: string; water_ml: number | null; steps: number | null; weight_kg: number | null }[] | null,
        rest: { log_date: string }[] | null,
      ) => {
        const s = new Set<string>()
        for (const r of rows ?? []) {
          if ((r.water_ml ?? 0) > 0 || (r.steps ?? 0) > 0 || r.weight_kg !== null) s.add(r.log_date)
        }
        for (const r of rest ?? []) s.add(r.log_date)
        return s
      }

      const mine = activeSet(mySum.data as never, myRest.data as never)
      const theirs = activeSet(pSum.data as never, pRest.data as never)

      const both = new Set<string>()
      for (const d of mine) {
        if (theirs.has(d)) both.add(d)
      }
      return streak(both, today)
    },
  })
}

export function useCoopChallenge(partnerId: string) {
  const uid = useUserId()
  const qc = useQueryClient()
  const toast = useToast()
  const today = todayISO()

  const query = useQuery({
    queryKey: ['coopChallenge', uid, partnerId, today],
    enabled: Boolean(uid && partnerId),
    refetchInterval: 45_000,
    queryFn: async (): Promise<CoopProgress | null> => {
      const { data: pid } = await supabase.rpc('get_my_partnership_id')
      if (!pid) return null

      const { data: row, error } = await supabase
        .from('coop_challenges')
        .select('*')
        .eq('partnership_id', pid)
        .eq('status', 'active')
        .gte('end_date', addDaysISO(today, -1))
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (error || !row) return null
      const challenge = row as CoopChallenge

      let myHits = 0
      let partnerHits = 0

      if (challenge.metric === 'habits') {
        const [myLogs, pLogs] = await Promise.all([
          supabase.from('habit_logs').select('log_date').eq('user_id', uid).gte('log_date', challenge.start_date).lte('log_date', challenge.end_date),
          supabase.from('habit_logs').select('log_date').eq('user_id', partnerId).gte('log_date', challenge.start_date).lte('log_date', challenge.end_date),
        ])
        myHits = new Set(((myLogs.data ?? []) as { log_date: string }[]).map((r) => r.log_date)).size
        partnerHits = new Set(((pLogs.data ?? []) as { log_date: string }[]).map((r) => r.log_date)).size
      } else {
        const [mySum, pSum] = await Promise.all([
          supabase
            .from('daily_summaries')
            .select('log_date,water_ml,steps')
            .eq('user_id', uid)
            .gte('log_date', challenge.start_date)
            .lte('log_date', challenge.end_date),
          supabase
            .from('daily_summaries')
            .select('log_date,water_ml,steps')
            .eq('user_id', partnerId)
            .gte('log_date', challenge.start_date)
            .lte('log_date', challenge.end_date),
        ])
        const count = (rows: { water_ml: number | null; steps: number | null }[] | null) =>
          (rows ?? []).filter((r) => (challenge.metric === 'water' ? (r.water_ml ?? 0) >= 1500 : (r.steps ?? 0) >= 5000)).length

        myHits = count(mySum.data as never)
        partnerHits = count(pSum.data as never)
      }

      const totalHits = myHits + partnerHits
      const completed = totalHits >= challenge.target_hits
      const msLeft = Date.parse(challenge.end_date) - Date.parse(today)
      const daysLeft = Math.max(0, Math.round(msLeft / 86_400_000))

      return { challenge, myHits, partnerHits, totalHits, completed, daysLeft }
    },
  })

  const actions = useMemo(
    () => ({
      start: async (preset: { metric: CoopMetric; title: string; durationDays: 5 | 7; targetHits: number }): Promise<boolean> => {
        if (!uid) return false
        hapticTap()
        const { data: pid, error: pidErr } = await supabase.rpc('get_my_partnership_id')
        if (pidErr || !pid) {
          toast.show("Couldn't find your partner link.", 'error')
          return false
        }
        const startDate = todayISO()
        const endDate = addDaysISO(startDate, preset.durationDays - 1)
        const { error } = await supabase.from('coop_challenges').insert({
          partnership_id: pid,
          created_by: uid,
          metric: preset.metric,
          title: preset.title,
          duration_days: preset.durationDays,
          target_hits: preset.targetHits,
          start_date: startDate,
          end_date: endDate,
          status: 'active',
        })
        if (error) {
          toast.show("Couldn't start co-op challenge.", 'error')
          return false
        }
        await qc.invalidateQueries({ queryKey: ['coopChallenge', uid, partnerId] })
        toast.show(`Co-op started: ${preset.title}!`)
        return true
      },

      finish: async (id: string, status: 'completed' | 'cancelled'): Promise<boolean> => {
        hapticTap()
        const { error } = await supabase.from('coop_challenges').update({ status }).eq('id', id)
        if (error) {
          toast.show("Couldn't update challenge.", 'error')
          return false
        }
        await qc.invalidateQueries({ queryKey: ['coopChallenge', uid, partnerId] })
        return true
      },
    }),
    [uid, partnerId, qc, toast],
  )

  return { data: query.data ?? null, isLoading: query.isLoading, actions }
}