import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/Toast'
import { sparklePop } from '@/lib/confetti'
import { hapticSuccess, hapticTap } from '@/lib/haptics'
import { cleanText } from '@/lib/sanitize'
import { supabase } from '@/lib/supabase'
import { useUserId } from '@/features/tracking/api'

export interface Habit {
  id: string
  title: string
  emoji: string
  sort_order: number
}

export function useHabits(date: string) {
  const uid = useUserId()
  const qc = useQueryClient()
  const toast = useToast()

  const listQuery = useQuery({
    queryKey: ['habits', uid],
    enabled: Boolean(uid),
    queryFn: async (): Promise<Habit[]> => {
      const { data, error } = await supabase
        .from('habits')
        .select('id,title,emoji,sort_order')
        .eq('user_id', uid)
        .eq('archived', false)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true })
      if (error) throw error
      return (data ?? []) as Habit[]
    },
  })

  const logsQuery = useQuery({
    queryKey: ['habitLogs', uid, date],
    enabled: Boolean(uid),
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from('habit_logs')
        .select('habit_id')
        .eq('user_id', uid)
        .eq('log_date', date)
      if (error) throw error
      return ((data ?? []) as { habit_id: string }[]).map((r) => r.habit_id)
    },
  })

  const habits = listQuery.data ?? []
  const doneSet = useMemo(() => new Set(logsQuery.data ?? []), [logsQuery.data])

  const actions = useMemo(
    () => ({
      toggle: async (habitId: string) => {
        if (!uid) return
        const wasDone = doneSet.has(habitId)
        const nextIds = wasDone ? [...doneSet].filter((id) => id !== habitId) : [...doneSet, habitId]
        hapticTap()

        qc.setQueryData<string[]>(['habitLogs', uid, date], nextIds)

        // Celebrate when every active micro-habit for the day is checked off
        if (!wasDone && habits.length > 0 && nextIds.length >= habits.length) {
          sparklePop({ x: 0.5, y: 0.42 })
          hapticSuccess()
          toast.show('All micro-habits done!')
        }

        const { error } = wasDone
          ? await supabase.from('habit_logs').delete().eq('habit_id', habitId).eq('user_id', uid).eq('log_date', date)
          : await supabase.from('habit_logs').upsert({ habit_id: habitId, user_id: uid, log_date: date }, { onConflict: 'habit_id,log_date' })

        if (error) {
          await qc.invalidateQueries({ queryKey: ['habitLogs', uid, date] })
          toast.show("Couldn't save habit. Check your connection.", 'error')
        }
      },

      add: async (title: string, emoji: string): Promise<boolean> => {
        if (!uid) return false
        const clean = cleanText(title, 40)
        if (!clean) return false
        const id = crypto.randomUUID()
        const nextOrder = habits.length
        const safeEmoji = emoji.trim().slice(0, 8) || '✨'

        qc.setQueryData<Habit[]>(['habits', uid], (cur = []) => [
          ...cur,
          { id, title: clean, emoji: safeEmoji, sort_order: nextOrder },
        ])

        const { error } = await supabase
          .from('habits')
          .insert({ id, user_id: uid, title: clean, emoji: safeEmoji, sort_order: nextOrder })

        if (error) {
          await qc.invalidateQueries({ queryKey: ['habits', uid] })
          toast.show("Couldn't add habit.", 'error')
          return false
        }
        return true
      },

      remove: async (habitId: string): Promise<boolean> => {
        if (!uid) return false
        hapticTap()
        qc.setQueryData<Habit[]>(['habits', uid], (cur = []) => cur.filter((h) => h.id !== habitId))
        const { error } = await supabase.from('habits').update({ archived: true }).eq('id', habitId).eq('user_id', uid)
        if (error) {
          await qc.invalidateQueries({ queryKey: ['habits', uid] })
          toast.show("Couldn't remove habit.", 'error')
          return false
        }
        return true
      },
    }),
    [uid, date, doneSet, habits.length, qc, toast],
  )

  return {
    habits,
    doneSet,
    doneCount: habits.filter((h) => doneSet.has(h.id)).length,
    isLoading: listQuery.isLoading,
    actions,
  }
}