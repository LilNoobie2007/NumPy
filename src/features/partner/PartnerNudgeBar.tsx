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

type PokeId = 'water' | 'walk' | 'proud'

const POKES: readonly { id: PokeId; emoji: string; label: string; messages: readonly string[] }[] = [
  {
    id: 'water',
    emoji: '💧',
    label: 'Drink water',
    messages: [
      'Quick sip check — paani piyo cutie 💧',
      'Bottle uthao aur ek glass paani pee lo mere liye 💧',
      'Glow check! Ek thanda glass paani ho jaye ✨',
      'Kaam chalta rahega, pehle ek sip paani le lo 💧',
      'Pyaas lagne se pehle hi paani pee lo boss 😉',
      'Chhota sa hydration break le lo na 💧',
      'Chai-coffee ke beech mein thoda paani bhi zaroori hai 💧',
      'Bottle bura maan jayegi, ek glass khatam karo 💧',
      'Sending hydration vibes — take a quick sip ✨',
      'Ek glass paani abhi, phir fresh feel hoga 💧',
      'Water check-in! Apna khayal rakho ❤️',
      'Sip by sip aaj ka goal done kar dena 💧',
      'Oye cutie, paani piya ya bhool gaye? 💧',
      'Quick reminder from your favourite person: drink water 💧',
      'Refill the bottle and take a big sip right now ✨',
      'Aaj ka hydration ring close karna hai — paani piyo 💧',
    ],
  },
  {
    id: 'walk',
    emoji: '👟',
    label: 'Walk time',
    messages: [
      'Chalo thoda walk kar lete hain 👟',
      '10 minute fresh air break le lo — mast lagega 🌿',
      'Shoes miss kar rahe hain tumhe, ek chhota round maar aao 👟',
      'Screen se thoda door, ek pyaari si walk ho jaye ✨',
      'Favourite gaana lagao aur thoda tehel lo 🎧👟',
      'Couch ko break do, chalo steps ring aage badhao 😉',
      'Stretch your legs — 10 mins bhi kaafi hai 👟',
      'Evening walk vibes! Thoda chal ke mind fresh kar lo 🌙',
      'Lift skip karo aaj, thode extra steps le lo 👟',
      'Walk time! Main cheer kar raha hoon yahan se ❤️',
      'Ek chhota sa round baaki ka din better bana dega 👟',
      'Move a little today — you’ve got this ✨',
      'Chalo call pe chalte-chalte baat karte hain 👟',
      'Steps check-in! Thoda tehelne ka time ho gaya 👟',
      'Fresh air + light walk = instant mood boost 🌿',
      'Pairon ko thoda stretch do, aaj ka walk ring bharo 👟',
    ],
  },
  {
    id: 'proud',
    emoji: '❤️',
    label: 'Proud of you',
    messages: [
      'Super proud of your consistency today ❤️',
      'Tum sach mein kamaal kar rahe ho aaj ✨',
      'Just wanted to say I’m really proud of you ❤️',
      'Chhoti-chhoti wins hi sabse special hoti hain — well done ✨',
      'Your effort today didn’t go unnoticed ❤️',
      'Aaj ka vibe aur discipline dono 10/10 hain 🔥',
      'So lucky to cheer you on every day ❤️',
      'Keep shining — tum bohot achha kar rahe ho ✨',
      'Big hug from here, proud of how you showed up today 🤗',
      'Nazar na lage tumhari consistency ko ✨❤️',
      'You’re doing better than you think — proud of you ❤️',
      'Aaj tumne sach mein impress kar diya 🔥',
      'Sending extra love and good energy your way ❤️',
      'Steady progress every day — love seeing you win ✨',
      'Just a reminder: you’re crushing it lately ❤️',
      'Best teammate ever — proud of you today and always 💌',
    ],
  },
]

const REACTIONS = ['❤️', '🔥', '👏', '🥰'] as const
const COOLDOWN_MS = 60 * 60 * 1000
const FIFTEEN_DAYS_MS = 15 * 86_400_000
const POKE_HISTORY_KEY = 'numpy_poke_history_v1'

/** Picks a message not used in the last 15 days (falls back to least-recently-used). */
function pickFreshPoke(id: PokeId, messages: readonly string[]): string {
  const now = Date.now()
  let history: Record<string, number> = {}
  try {
    history = JSON.parse(localStorage.getItem(POKE_HISTORY_KEY) || '{}') as Record<string, number>
  } catch {
    history = {}
  }

  const fresh = messages.filter((m) => {
    const ts = history[`${id}:${m}`]
    return !ts || now - ts >= FIFTEEN_DAYS_MS
  })

  let chosen: string
  if (fresh.length > 0) {
    chosen = fresh[Math.floor(Math.random() * fresh.length)]
  } else {
    chosen = [...messages].sort((a, b) => (history[`${id}:${a}`] ?? 0) - (history[`${id}:${b}`] ?? 0))[0]
  }

  history[`${id}:${chosen}`] = now
  try {
    localStorage.setItem(POKE_HISTORY_KEY, JSON.stringify(history))
  } catch {
    // ignore private storage restrictions
  }
  return chosen
}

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
              key={p.id}
              type="button"
              aria-disabled={sending || onCooldown}
              onClick={() => void sendNudge('poke', p.emoji, pickFreshPoke(p.id, p.messages))}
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