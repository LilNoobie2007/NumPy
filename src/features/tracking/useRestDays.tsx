import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/Toast'
import { addDaysISO, todayISO } from '@/lib/dates'
import { hapticTap } from '@/lib/haptics'
import { supabase } from '@/lib/supabase'
import { useUserId } from '@/features/tracking/api'

/** Fetches the last 60 days of Rest / Recovery days (used to freeze streaks). */
export function useRestDays(targetUserId?: string) {
  const ownId = useUserId()
  const uid = targetUserId ?? ownId
  const qc = useQueryClient()
  const toast = useToast()
  const [toggling, setToggling] = useState(false)
  const since = addDaysISO(todayISO(), -60)

  const query = useQuery({
    queryKey: ['restDays', uid],
    enabled: Boolean(uid),
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from('rest_days')
        .select('log_date')
        .eq('user_id', uid)
        .gte('log_date', since)
      if (error) throw error
      return ((data ?? []) as { log_date: string }[]).map((r) => r.log_date)
    },
  })

  const set = new Set(query.data ?? [])

  async function toggle(date: string) {
    if (!ownId || toggling) return
    hapticTap()
    const active = set.has(date)
    setToggling(true)

    // Optimistic update
    qc.setQueryData<string[]>(['restDays', ownId], (prev = []) =>
      active ? prev.filter((d) => d !== date) : [...prev, date],
    )

    const { error } = active
      ? await supabase.from('rest_days').delete().eq('user_id', ownId).eq('log_date', date)
      : await supabase.from('rest_days').upsert({ user_id: ownId, log_date: date }, { onConflict: 'user_id,log_date' })

    setToggling(false)
    if (error) {
      await qc.invalidateQueries({ queryKey: ['restDays', ownId] })
      toast.show("Couldn't update rest day. Check your connection.", 'error')
      return
    }
    toast.show(active ? 'Rest day turned off.' : 'Rest day on — streaks protected.')
  }

  return { dates: set, toggle, toggling, isLoading: query.isLoading }
}