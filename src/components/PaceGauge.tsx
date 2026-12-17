import { motion } from 'framer-motion'
import { RING_COLORS } from '@/components/TripleHeart'

interface Props {
  current: number
  goal: number
  /** Only compare against current clock time when viewing today */
  isToday: boolean
}

const START_HOUR = 7
const END_HOUR = 22
const R = 44
const CX = 60
const CY = 58
const ARC_LEN = Math.PI * R

function polar(angleDeg: number, radius: number) {
  const rad = (angleDeg * Math.PI) / 180
  return { x: CX + radius * Math.cos(rad), y: CY - radius * Math.sin(rad) }
}

function expectedRatioNow(): number {
  const now = new Date()
  const hour = now.getHours() + now.getMinutes() / 60
  return Math.min(1, Math.max(0, (hour - START_HOUR) / (END_HOUR - START_HOUR)))
}

/** Analog semicircular hydration pace dial comparing intake against time of day. */
export function PaceGauge({ current, goal, isToday }: Props) {
  const pct = goal > 0 ? Math.min(1, Math.max(0, current / goal)) : 0
  const expected = isToday ? expectedRatioNow() : 1
  const done = current >= goal && goal > 0

  // Needle sweeps from -90 deg (left, 0%) to +90 deg (right, 100%)
  const needleAngle = -90 + pct * 180
  const markerDeg = 180 - expected * 180
  const markerPt = polar(markerDeg, R)

  const diffMl = Math.round(current - expected * goal)
  let badge = 'On pace'
  let badgeClass = 'bg-sea/15 text-sea'

  if (done) {
    badge = 'Goal met ✓'
    badgeClass = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
  } else if (!isToday) {
    badge = `${Math.round(pct * 100)}% logged`
    badgeClass = 'bg-chalk text-ink-soft'
  } else if (diffMl >= 200) {
    badge = 'Ahead of pace'
    badgeClass = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
  } else if (diffMl <= -250) {
    const glasses = Math.max(1, Math.round(Math.abs(diffMl) / 250))
    badge = `${glasses} ${glasses === 1 ? 'glass' : 'glasses'} behind`
    badgeClass = 'bg-marigold/15 text-amber-700 dark:text-marigold'
  }

  const ticks = [0, 0.25, 0.5, 0.75, 1]

  return (
    <div className="mt-3 flex items-center gap-3.5 rounded-2xl bg-chalk/75 px-3.5 py-2.5">
      <svg viewBox="0 0 120 68" className="h-[54px] w-[96px] shrink-0 text-ink" aria-hidden="true">
        {/* Background track */}
        <path
          d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.14}
          strokeWidth={8}
          strokeLinecap="round"
        />

        {/* Active fill arc */}
        <motion.path
          d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`}
          fill="none"
          stroke={done ? '#10B981' : RING_COLORS.water}
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={ARC_LEN}
          initial={{ strokeDashoffset: ARC_LEN }}
          animate={{ strokeDashoffset: ARC_LEN * (1 - pct) }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        />

        {/* Subtle analog dial ticks */}
        {ticks.map((t) => {
          const deg = 180 - t * 180
          const a = polar(deg, R - 10)
          const b = polar(deg, R - 6)
          return <line key={t} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" strokeOpacity={0.28} strokeWidth={1.5} strokeLinecap="round" />
        })}

        {/* Expected time-of-day pace marker */}
        {isToday && expected > 0.04 && expected < 0.98 && !done && (
          <circle cx={markerPt.x} cy={markerPt.y} r={3.2} fill={RING_COLORS.steps} stroke="rgb(var(--surface))" strokeWidth={1.4} />
        )}

        {/* Animated speedometer needle */}
        <motion.g
          style={{ originX: `${CX}px`, originY: `${CY}px` }}
          initial={{ rotate: -90 }}
          animate={{ rotate: needleAngle }}
          transition={{ type: 'spring', stiffness: 130, damping: 18 }}
        >
          <line x1={CX} y1={CY} x2={CX} y2={CY - R + 12} stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />
        </motion.g>
        <circle cx={CX} cy={CY} r={4.2} fill="currentColor" />
      </svg>

      <div className="min-w-0 flex-1">
        <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${badgeClass}`}>{badge}</span>
        <p className="mt-1 text-xs text-ink-mute">
          {done
            ? 'Hydration locked in for the day.'
            : `${Math.max(0, goal - current).toLocaleString('en-IN')} ml left · ${Math.round(pct * 100)}%`}
        </p>
      </div>
    </div>
  )
}