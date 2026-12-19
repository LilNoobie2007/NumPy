import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Sheet } from '@/components/Sheet'
import { partyPopper } from '@/lib/confetti'
import { hapticCelebrate, hapticTap } from '@/lib/haptics'
import type { Partner } from '@/features/partner/api'
import { useCoopChallenge, useDuoStreak, type CoopMetric } from '@/features/partner/useDuoCoop'

const PRESETS: readonly {
  metric: CoopMetric
  emoji: string
  title: string
  subtitle: string
  durationDays: 5 | 7
  targetHits: number
}[] = [
  {
    metric: 'water',
    emoji: '💧',
    title: '5-Day Hydration Pact',
    subtitle: '8 combined hydrated days (1.5L+ each)',
    durationDays: 5,
    targetHits: 8,
  },
  {
    metric: 'steps',
    emoji: '👟',
    title: '7-Day Walk Squad',
    subtitle: '10 combined active days (5,000+ steps)',
    durationDays: 7,
    targetHits: 10,
  },
  {
    metric: 'habits',
    emoji: '✨',
    title: '5-Day Micro-Habit Sprint',
    subtitle: '8 combined habit check-in days',
    durationDays: 5,
    targetHits: 8,
  },
]

export function DuoCoopCard({ partner }: { partner: Partner }) {
  const firstName = partner.name ? partner.name.split(' ')[0] : 'Partner'
  const duoStreak = useDuoStreak(partner.id).data ?? 0
  const coop = useCoopChallenge(partner.id)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const celebratedRef = useRef<string | null>(null)
  useEffect(() => {
    const id = coop.data?.challenge.id
    if (id && coop.data?.completed && celebratedRef.current !== id) {
      celebratedRef.current = id
      partyPopper()
      hapticCelebrate()
    }
  }, [coop.data?.challenge.id, coop.data?.completed])

  const active = coop.data
  const pct = active ? Math.min(100, Math.round((active.totalHits / active.challenge.target_hits) * 100)) : 0

  return (
    <section className="card space-y-3" aria-labelledby="duo-coop-heading">
      <div className="flex items-center justify-between gap-2">
        <h2 id="duo-coop-heading" className="text-lg font-bold">
          Duo Co-op
        </h2>
        <span className="rounded-full bg-marigold/15 px-3 py-1 text-xs font-bold text-amber-700 dark:text-marigold">
          🔥 {duoStreak}d duo streak
        </span>
      </div>

      {active ? (
        <div className="space-y-2.5 rounded-2xl bg-chalk/75 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-ink">{active.challenge.title}</p>
            <span className="shrink-0 text-xs font-semibold text-ink-mute">
              {active.completed ? '🎉 Won!' : `${active.daysLeft}d left`}
            </span>
          </div>

          <div className="h-3 overflow-hidden rounded-full bg-ink/10">
            <motion.div
              className={`h-full rounded-full ${active.completed ? 'bg-emerald-500' : 'bg-heart-deep'}`}
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-ink-soft">
            <span>
              You {active.myHits} · {firstName} {active.partnerHits}
            </span>
            <span className="font-bold text-ink">
              {active.totalHits}/{active.challenge.target_hits} days
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            {active.completed ? (
              <button
                type="button"
                className="btn-primary !min-h-[38px] !px-4 text-xs"
                onClick={() => void coop.actions.finish(active.challenge.id, 'completed')}
              >
                Celebrate &amp; archive
              </button>
            ) : (
              <button
                type="button"
                className="link-action !min-h-[32px] !px-3 !text-xs"
                onClick={() => void coop.actions.finish(active.challenge.id, 'cancelled')}
              >
                End early
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-chalk/75 px-3.5 py-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">Start a 5-day or 7-day pact</p>
            <p className="text-xs text-ink-mute">Team up on water, steps, or micro-habits.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              hapticTap()
              setOpen(true)
            }}
            className="btn-ink shrink-0 !min-h-[38px] !px-3.5 text-xs"
          >
            Start
          </button>
        </div>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="Start a Duo Co-op">
        <div className="space-y-2.5">
          {PRESETS.map((p) => (
            <button
              key={p.title}
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                const ok = await coop.actions.start(p)
                setBusy(false)
                if (ok) setOpen(false)
              }}
              className="flex w-full items-center gap-3 rounded-2xl bg-chalk p-3.5 text-left transition hover:bg-ink/10 active:scale-[0.98]"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-surface text-xl" aria-hidden="true">
                {p.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-ink">{p.title}</p>
                <p className="text-xs text-ink-soft">{p.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </Sheet>
    </section>
  )
}