import { CX, CY, HEART, RING_COLORS } from '@/components/TripleHeart'
import { clamp01 } from '@/lib/progress'

// A plain-SVG version of the heart rings for the calendar, where dozens are on screen at once.
// No animation and no framer-motion, so a whole month stays cheap to draw.
const RINGS = [
  { key: 'steps', scale: 1, color: RING_COLORS.steps },
  { key: 'water', scale: 0.7, color: RING_COLORS.water },
  { key: 'weight', scale: 0.4, color: RING_COLORS.weight },
] as const

interface Props {
  steps: number
  water: number
  weight: number
  size?: number
  thickness?: number
}

/** Decorative: whoever uses it should describe the day in text, for example on the button around it. */
export function MiniHearts({ steps, water, weight, size = 34, thickness = 3 }: Props) {
  const values = { steps, water, weight }
  return (
    <svg viewBox="0 1 32 29" width={size} height={(size * 29) / 32} aria-hidden="true" className="text-ink">
      {RINGS.map((r) => {
        const v = clamp01(values[r.key])
        const w = thickness / r.scale // keeps every ring the same visual thickness
        return (
          <g key={r.key} transform={`translate(${CX} ${CY}) scale(${r.scale}) translate(${-CX} ${-CY})`}>
            <path d={HEART} fill="none" stroke="currentColor" strokeOpacity={0.14} strokeWidth={w} strokeLinejoin="round" />
            {v > 0.01 && (
              <path
                d={HEART}
                fill="none"
                stroke={r.color}
                strokeWidth={w}
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                strokeDasharray={`${v} 1`}
              />
            )}
          </g>
        )
      })}
    </svg>
  )
}
