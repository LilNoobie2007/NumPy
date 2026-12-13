import { useQuery } from '@tanstack/react-query'
import { monthRange, type DayLog } from '@/lib/calendar'
import { supabase } from '@/lib/supabase'
import type { PeriodRow } from '@/features/tracking/api'

export interface CalendarMonthData {
  /** one entry per day that has any water, steps or weight logged */
  days: (DayLog & { date: string })[]
  /** latest weigh-in before the month starts, so the weight ring can carry forward */
  baseWeight: number | null
  /** periods that overlap the month (empty when periods aren't tracked or shared) */
  periods: PeriodRow[]
}

/**
 * One month of one person's water, steps, weight and periods. Works for you or your partner:
 * row security hands back only what that person is allowed to share with you.
 */
export function useCalendarMonth(userId: string, month: string, withPeriods: boolean, refetchInterval?: number) {
  return useQuery({
    queryKey: ['calendar', userId, month, withPeriods],
    enabled: Boolean(userId),
    refetchInterval,
    queryFn: async (): Promise<CalendarMonthData> => {
      const { first, last } = monthRange(month)

      const [summary, before] = await Promise.all([
        supabase.from('daily_summaries').select('log_date,water_ml,steps,weight_kg').eq('user_id', userId).gte('log_date', first).lte('log_date', last),
        supabase.from('weight_logs').select('weight_kg').eq('user_id', userId).lt('log_date', first).order('log_date', { ascending: false }).limit(1).maybeSingle(),
      ])
      if (summary.error) throw summary.error
      if (before.error) throw before.error

      let periods: PeriodRow[] = []
      if (withPeriods) {
        const p = await supabase
          .from('period_logs')
          .select('id,start_date,end_date,ovulation_date,flow,symptoms')
          .eq('user_id', userId)
          .lte('start_date', last)
          .or(`end_date.gte.${first},end_date.is.null`)
          .order('start_date', { ascending: true })
        if (p.error) throw p.error
        periods = (p.data ?? []) as PeriodRow[]
      }

      return {
        days: ((summary.data ?? []) as { log_date: string; water_ml: number; steps: number | null; weight_kg: number | null }[]).map((r) => ({
          date: r.log_date,
          water_ml: Number(r.water_ml ?? 0),
          steps: r.steps === null ? null : Number(r.steps),
          weight_kg: r.weight_kg === null ? null : Number(r.weight_kg),
        })),
        baseWeight: before.data ? Number((before.data as { weight_kg: number }).weight_kg) : null,
        periods,
      }
    },
  })
}
