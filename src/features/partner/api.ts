import { useEffect, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/Toast'
import { defaultShared, REDEEM_MESSAGES, SHARE_ITEMS, type ShareMetric } from '@/lib/partner'
import { supabase } from '@/lib/supabase'
import { useUserId } from '@/features/tracking/api'

export interface Partner {
  id: string
  /** null until they finish setting up */
  name: string | null
  tracksPeriods: boolean
  linkedAt: string
}

export interface InviteCode {
  code: string
  /** milliseconds since 1970 */
  expiresAt: number
}

export type ShareMap = Record<ShareMetric, boolean>

/** Your partner, or null when you aren't linked yet (undefined while loading). */
export function usePartner(pollMs?: number) {
  const uid = useUserId()
  return useQuery({
    queryKey: ['partner', uid],
    enabled: Boolean(uid),
    refetchInterval: pollMs,
    queryFn: async (): Promise<Partner | null> => {
      const { data, error } = await supabase.rpc('get_partner_profile')
      if (error) throw error
      const row = (data as { partner_id: string; partner_name: string | null; partner_tracks_periods: boolean; linked_at: string }[] | null)?.[0]
      return row ? { id: row.partner_id, name: row.partner_name, tracksPeriods: row.partner_tracks_periods, linkedAt: row.linked_at } : null
    },
  })
}

/** Which of your partner's metrics they have shared with you. */
export function usePartnerSharing(partnerId: string) {
  const uid = useUserId()
  return useQuery({
    queryKey: ['partnerSharing', uid, partnerId],
    enabled: Boolean(uid && partnerId),
    refetchInterval: 60_000,
    queryFn: async (): Promise<Partial<ShareMap>> => {
      const { data, error } = await supabase.rpc('get_partner_sharing')
      if (error) throw error
      const map: Partial<ShareMap> = {}
      for (const r of (data ?? []) as { metric: ShareMetric; visible: boolean }[]) map[r.metric] = r.visible
      return map
    },
  })
}

/** What you share with your partner. No saved row means the default (everything except periods). */
export function useMyShareSettings() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['shareSettings', uid],
    enabled: Boolean(uid),
    queryFn: async (): Promise<ShareMap> => {
      const { data, error } = await supabase.from('share_settings').select('metric,visible_to_partner').eq('owner_id', uid)
      if (error) throw error
      const saved = new Map<string, boolean>(
        (data ?? []).map((r: { metric: string; visible_to_partner: boolean }): [string, boolean] => [r.metric, r.visible_to_partner]),
      )
      const map = {} as ShareMap
      for (const item of SHARE_ITEMS) map[item.metric] = saved.get(item.metric) ?? defaultShared(item.metric)
      return map
    },
  })
}

/** Your live invite code, if you have one that hasn't expired. */
export function useInviteCode() {
  const uid = useUserId()
  return useQuery({
    queryKey: ['invite', uid],
    enabled: Boolean(uid),
    queryFn: async (): Promise<InviteCode | null> => {
      const { data, error } = await supabase.from('invite_codes').select('code,expires_at').eq('creator_id', uid).maybeSingle()
      if (error) throw error
      return data ? { code: data.code as string, expiresAt: Date.parse(data.expires_at as string) } : null
    },
  })
}

/** Refreshes the partner query the moment your partnership is created or removed. */
export function useLinkRealtime() {
  const uid = useUserId()
  const qc = useQueryClient()
  useEffect(() => {
    if (!uid) return
    const channel = supabase
      .channel(`link-${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partnership_members', filter: `user_id=eq.${uid}` }, () => {
        void qc.invalidateQueries({ queryKey: ['partner', uid] })
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [uid, qc])
}

const PARTNER_TABLES = [
  'weight_logs',
  'water_logs',
  'step_logs',
  'mood_logs',
  'food_logs',
  'period_logs',
  'wellness_logs',
  'habit_logs',
] as const

/**
 * Refreshes your partner's data as they log. Realtime respects row security, so you only hear
 * about rows you are allowed to see. Deletes and changes to what they share arrive through the
 * polling the queries already do.
 */
export function usePartnerRealtime(partnerId: string) {
  const qc = useQueryClient()
  useEffect(() => {
    if (!partnerId) return
    let timer: number | undefined
    const refresh = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'partner' && q.queryKey.includes(partnerId) })
      }, 300)
    }

    let channel = supabase.channel(`partner-${partnerId}`)
    for (const table of PARTNER_TABLES) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `user_id=eq.${partnerId}` }, refresh)
    }
    channel.subscribe()

    return () => {
      window.clearTimeout(timer)
      void supabase.removeChannel(channel)
    }
  }, [partnerId, qc])
}

const GENERIC_ERROR = "That didn't work. Check your connection and try again."

export function usePartnerActions() {
  const uid = useUserId()
  const qc = useQueryClient()
  const toast = useToast()

  return useMemo(() => {
    const refreshLink = () => Promise.all([qc.invalidateQueries({ queryKey: ['partner', uid] }), qc.invalidateQueries({ queryKey: ['invite', uid] })])

    return {
      createCode: async (): Promise<boolean> => {
        const { error } = await supabase.rpc('create_invite_code')
        if (error) {
          toast.show(error.message.includes('already_linked') ? "You're already linked to a partner." : GENERIC_ERROR, 'error')
          await refreshLink()
          return false
        }
        await qc.invalidateQueries({ queryKey: ['invite', uid] })
        return true
      },

      revokeCode: async (): Promise<boolean> => {
        const { error } = await supabase.rpc('revoke_invite_code')
        if (error) {
          toast.show(GENERIC_ERROR, 'error')
          return false
        }
        await qc.invalidateQueries({ queryKey: ['invite', uid] })
        return true
      },

      /** Tries a code someone gave you. On failure, `message` says what to tell the person. */
      redeem: async (code: string): Promise<{ ok: true } | { ok: false; message: string }> => {
        const { data, error } = await supabase.rpc('redeem_invite_code', { p_code: code })
        if (error) return { ok: false, message: GENERIC_ERROR }
        const status = String(data)
        if (status === 'ok') {
          await refreshLink()
          toast.show("You're linked.")
          return { ok: true }
        }
        return { ok: false, message: REDEEM_MESSAGES[status] ?? GENERIC_ERROR }
      },

      unlink: async (partnerId: string): Promise<boolean> => {
        const { error } = await supabase.rpc('unlink_partner')
        if (error) {
          toast.show(GENERIC_ERROR, 'error')
          return false
        }
        // Drop everything cached about the partner so none of it can linger on screen.
        qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'partner' && q.queryKey.includes(partnerId) })
        await refreshLink()
        toast.show('Unlinked.')
        return true
      },

      setShare: async (metric: ShareMetric, visible: boolean): Promise<boolean> => {
        const key = ['shareSettings', uid]
        qc.setQueryData<ShareMap>(key, (old) => (old ? { ...old, [metric]: visible } : old))
        const { error } = await supabase.from('share_settings').upsert(
          // Turning periods on records when consent was given; the database refuses it without that.
          { owner_id: uid, metric, visible_to_partner: visible, consented_at: metric === 'periods' && visible ? new Date().toISOString() : null },
          { onConflict: 'owner_id,metric' },
        )
        await qc.invalidateQueries({ queryKey: key })
        if (error) {
          toast.show(GENERIC_ERROR, 'error')
          return false
        }
        return true
      },
    }
  }, [uid, qc, toast])
}
