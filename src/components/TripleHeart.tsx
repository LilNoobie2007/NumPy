import type { ComponentProps } from 'react'
import { motion } from 'framer-motion'

export const RING_COLORS = {
  steps: '#F5A524',
  water: '#1FA2C9',
  weight: '#7B5CE6',
} as const

// One heart, drawn in a 32-wide box. Three scaled copies make the nested rings:
// steps outside, water in the middle, weight inside.
export const HEART =
  'M16 28 C16 28 2 19 2 10.5 C2 6 5.5 3 9.5 3 C12.5 3 14.8 4.6 16 7 C17.2 4.6 19.5 3 22.5 3 C26.5 3 30 6 30 10.5 C30 19 16 28 16 28 Z'
export const CX = 16
export const CY = 15.5

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0)

interface Props {
  /** 0 to 1 for each ring */
  steps: number
  water: number
  weight: number
  size?: number
  /** ring thickness in the 32-unit box */
  thickness?: number
  className?: string
}

export function TripleHeart({ steps, water, weight, size = 240, thickness = 2.6, className }: Props) {
  const rings = [
    { label: 'Steps', value: clamp01(steps), color: RING_COLORS.steps, scale: 1 },
    { label: 'Water', value: clamp01(water), color: RING_COLORS.water, scale: 0.7 },
    { label: 'Weight', value: clamp01(weight), color: RING_COLORS.weight, scale: 0.4 },
  ]
  const allDone = rings.every((r) => r.value >= 1)
  const label = rings.map((r) => `${r.label} ${Math.round(r.value * 100)} percent`).join(', ')

  return (
    <motion.svg
      role="img"
      aria-label={label}
      viewBox="0 1 32 29"
      width={size}
      height={(size * 29) / 32}
      className={className}
      style={allDone ? { filter: 'drop-shadow(0 0 10px rgba(245, 165, 36, 0.35))' } : undefined}
      animate={allDone ? { scale: [1, 1.07, 1] } : { scale: 1 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      {rings.map((r, i) => {
        const w = thickness / r.scale
        return (
          <g key={r.label} transform={`translate(${CX} ${CY}) scale(${r.scale}) translate(${-CX} ${-CY})`}>
            <path
              d={HEART}
              fill="none"
              stroke="currentColor"
              strokeOpacity={0.16}
              strokeWidth={w}
              strokeLinejoin="round"
            />
            <motion.path
              d={HEART}
              fill="none"
              stroke={r.color}
              strokeWidth={w}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0, opacity: 0 } as unknown as ComponentProps<typeof motion.path>['initial']}
              animate={
                { pathLength: r.value, opacity: r.value > 0.001 ? 1 : 0 } as unknown as ComponentProps<
                  typeof motion.path
                >['animate']
              }
              transition={{ duration: 0.72, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
            />
          </g>
        )
      })}
    </motion.svg>
  )
}