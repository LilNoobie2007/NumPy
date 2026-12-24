import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/Toast'
import { sparklePop } from '@/lib/confetti'
import { todayISO } from '@/lib/dates'
import { hapticSuccess, hapticTap } from '@/lib/haptics'
import { supabase } from '@/lib/supabase'
import type { Partner } from '@/features/partner/api'
import { useUserId } from '@/features/tracking/api'

interface NudgeRow {
  id: string
  sender_id: string
  receiver_id: string
  kind: 'poke' | 'reaction'
  emoji: string
  message: string
  created_at: string
}

const POKES = [
  { emoji: '💧', label: 'Drink water', message: 'Quick sip check — paani piyo cutie 💧' },
  { emoji: '👟', label: 'Walk time', message: 'Chalo thoda walk kar lete hain 👟' },
  { emoji: '❤️', label: 'Proud of you', message: 'Super proud of your consistency today ❤️' },
] as const

const REACTIONS = ['❤️', '🔥', '👏', '🥰'] as const
const COOLDOWN_MS = 60 * 60 * 1000

export function PartnerNudgeBar({ partner }: { partner: Partner }) {
  const uid = useUserId()
  const qc = useQueryClient()
  const toast = useToast()
  const [sending, setSending] = useState(false)
  const [shaking, setShaking] = useState(false)
  const today = todayISO()
  const firstName = partner.name ? partner.name.split(' ')[0] : 'Partner'

  const nudgesQuery = useQuery({
    queryKey: ['partnerNudges', uid, partner.id],
    enabled: Boolean(uid && partner.id),
    refetchInterval: 30_000,
    queryFn: async (): Promise<NudgeRow[]> => {
      const { data, error } = await supabase
        .from('partner_nudges')
        .select('id,sender_id,receiver_id,kind,emoji,message,created_at')
        .or(`sender_id.eq.${uid},receiver_id.eq.${uid}`)
        .order('created_at', { ascending: false })
        .limit(12)
      if (error) throw error
      return (data ?? []) as NudgeRow[]
    },
  })

  const list = nudgesQuery.data ?? []
  const lastSentPoke = list.find((n) => n.sender_id === uid && n.kind === 'poke')
  const cooldownLeftMin = lastSentPoke
    ? Math.max(0, Math.ceil((Date.parse(lastSentPoke.created_at) + COOLDOWN_MS - Date.now()) / 60_000))
    : 0

  const latestFromPartner = list.find((n) => n.sender_id === partner.id && n.created_at.slice(0, 10) === today)

  function triggerShake() {
    setShaking(false)
    window.requestAnimationFrame(() => setShaking(true))
    window.setTimeout(() => setShaking(false), 300)
  }

  async function sendNudge(kind: 'poke' | 'reaction', emoji: string, message: string) {
    if (!uid || sending) return
    if (kind === 'poke' && cooldownLeftMin > 0) {
      triggerShake()
      toast.show(`Next poke ready in ${cooldownLeftMin} min.`, 'error')
      return
    }
    hapticTap()
    setSending(true)

    const { error } = await supabase.from('partner_nudges').insert({
      sender_id: uid,
      receiver_id: partner.id,
      kind,
      emoji,
      message,
      log_date: today,
    })

    if (error) {
      setSending(false)
      triggerShake()
      toast.show("Couldn't send right now. Check your connection.", 'error')
      return
    }

    void supabase.functions.invoke('notify', {
      body: { mode: 'poke', kind, emoji, message },
    })

    await qc.invalidateQueries({ queryKey: ['partnerNudges', uid, partner.id] })
    setSending(false)
    sparklePop({ x: 0.5, y: 0.3 })
    hapticSuccess()
    toast.show(kind === 'poke' ? `Poked ${firstName} ${emoji}` : `Cheered ${firstName} with ${emoji}`)
  }

  return (
    <section className="card space-y-3 !py-3.5" aria-label="Partner pokes and reactions">
      {latestFromPartner && (
        <div className="flex items-center gap-2.5 rounded-2xl bg-heart-soft/60 px-3 py-2 text-xs text-ink">
          <span className="text-base" aria-hidden="true">
            {latestFromPartner.emoji}
          </span>
          <p className="min-w-0 flex-1 font-semibold">
            {firstName}: <span className="font-normal text-ink-soft">{latestFromPartner.message}</span>
          </p>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow">Quick poke</span>
        {cooldownLeftMin > 0 && <span className="num text-[11px] font-semibold text-ink-mute">Ready in {cooldownLeftMin}m</span>}
      </div>

      <div className={`flex flex-wrap gap-1.5 ${shaking ? 'animate-shake' : ''}`}>
        {POKES.map((p) => {
          const onCooldown = cooldownLeftMin > 0
          return (
            <button
              key={p.label}
              type="button"
              aria-disabled={sending || onCooldown}
              onClick={() => void sendNudge('poke', p.emoji, p.message)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-chalk px-3 py-1.5 text-xs font-semibold text-ink transition active:scale-95 ${
                onCooldown || sending ? 'opacity-50' : 'hover:bg-ink/10'
              }`}
            >
              <span aria-hidden="true">{p.emoji}</span>
              <span>{p.label}</span>
            </button>
          )
        })}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-ink/10 pt-2.5">
        <span className="text-xs font-semibold text-ink-mute">Cheer {firstName}'s day</span>
        <div className="flex gap-1.5">
          {REACTIONS.map((em) => (
            <button
              key={em}
              type="button"
              disabled={sending}
              aria-label={`React with ${em}`}
              onClick={() => void sendNudge('reaction', em, `Cheered your day with ${em}`)}
              className="grid h-9 w-9 place-items-center rounded-full bg-chalk text-base transition hover:bg-heart-soft active:scale-90 disabled:opacity-50"
            >
              {em}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}