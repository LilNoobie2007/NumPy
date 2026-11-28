import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/Toast'
import { hhmm, type Notif } from '@/lib/notifications'
import { supabase } from '@/lib/supabase'
import { useUserId } from '@/features/tracking/api'

const FEED_LIMIT = 50

export function useNotifications() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['notifications', uid],
    enabled: Boolean(uid),
    queryFn: async (): Promise<Notif[]> => {
      const { data, error } = await supabase
        .from('notifications')
        .select('id, category, kind, body, created_at, read_at')
        .eq('user_id', uid)
        .neq('kind', 'test')
        .order('created_at', { ascending: false })
        .limit(FEED_LIMIT)
      if (error) throw error
      return data as Notif[]
    },
  })
}

/** Number of unread messages, for the dot on the bell. */
export function useUnreadCount() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['notifications', uid, 'unread'],
    enabled: Boolean(uid),
    refetchInterval: 120_000,
    queryFn: async (): Promise<number> => {
      const { count, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', uid)
        .neq('kind', 'test')
        .is('read_at', null)
      if (error) throw error
      return count ?? 0
    },
  })
}

/** Listens for new messages while the app is open and shows them as a toast. */
export function useNotificationRealtime() {
  const uid = useUserId()
  const qc = useQueryClient()
  const toast = useToast()
  useEffect(() => {
    if (!uid) return
    const channel = supabase
      .channel(`notifs-${uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, (payload) => {
        const row = payload.new as Partial<Notif>
        void qc.invalidateQueries({ queryKey: ['notifications', uid] })
        if (row.kind !== 'test' && typeof row.body === 'string') toast.show(row.body)
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [uid, qc, toast])
}

export function useFeedActions() {
  const uid = useUserId()
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications', uid] })

  const markAllRead = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', uid).is('read_at', null)
      if (error) throw error
    },
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('notifications').delete().eq('id', id).eq('user_id', uid)
      if (error) throw error
    },
    onSuccess: refresh,
  })
  const clearAll = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('notifications').delete().eq('user_id', uid)
      if (error) throw error
    },
    onSuccess: refresh,
  })
  return { markAllRead, remove, clearAll }
}

export interface Pref {
  enabled: boolean
  time: string | null // HH:MM, null = the default time
}

export function usePrefs() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['notifPrefs', uid],
    enabled: Boolean(uid),
    queryFn: async (): Promise<Record<string, Pref>> => {
      const { data, error } = await supabase.from('notification_prefs').select('category, enabled, preferred_time').eq('user_id', uid)
      if (error) throw error
      const out: Record<string, Pref> = {}
      for (const r of data) out[r.category as string] = { enabled: r.enabled as boolean, time: r.preferred_time ? hhmm(r.preferred_time as string) : null }
      return out
    },
  })
}

export function useSavePref() {
  const uid = useUserId()
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: async (v: { category: string; enabled: boolean; time: string | null }) => {
      const { error } = await supabase
        .from('notification_prefs')
        .upsert({ user_id: uid, category: v.category, enabled: v.enabled, preferred_time: v.time }, { onConflict: 'user_id,category' })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifPrefs', uid] }),
    onError: () => toast.show("Couldn't save that. Check your connection and try again.", 'error'),
  })
}

/** Which devices of yours get reminders. Used to say whether reminders are on at all. */
export function useSubscriptionCount() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['pushSubs', uid],
    enabled: Boolean(uid),
    queryFn: async (): Promise<number> => {
      const { count, error } = await supabase.from('push_subscriptions').select('id', { count: 'exact', head: true }).eq('user_id', uid)
      if (error) throw error
      return count ?? 0
    },
  })
}

