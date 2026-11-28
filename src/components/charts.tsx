import { formatDay, formatShort } from '@/lib/dates'

export interface Point {
  date: string
  value: number | null
}

const fmt = (n: number) => n.toLocaleString('en-IN')

interface BarProps {
  points: Point[]
  goal: number
  color: string
  /** read by screen readers in place of the picture */
  label: string
}

/** One bar per day. Solid bars reached the goal, lighter bars didn't. The dashed line is the goal. */
export function BarChart({ points, goal, color, label }: BarProps) {
  const W = 320
  const H = 120
  const TOP = 8
  const max = Math.max(goal * 1.15, ...points.map((p) => p.value ?? 0), 1)
  const slot = W / points.length
  const barW = Math.max(3, Math.min(28, slot * 0.64))
  const y = (v: number) => H - (v / max) * (H - TOP)

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full text-ink">
        <line x1={0} x2={W} y1={y(goal)} y2={y(goal)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="4 4" />
        {points.map((p, i) =>
          p.value ? (
            <rect
              key={p.date}
              x={i * slot + (slot - barW) / 2}
              y={y(p.value)}
              width={barW}
              height={H - y(p.value)}
              rx={Math.min(4, barW / 2)}
              fill={color}
              opacity={p.value >= goal ? 1 : 0.5}
            >
              <title>{`${formatDay(p.date)}: ${fmt(p.value)}`}</title>
            </rect>
          ) : null,
        )}
      </svg>
      <figcaption className="mt-1 flex justify-between text-xs text-ink-mute">
        <span>{formatShort(points[0].date)}</span>
        <span>{formatShort(points[points.length - 1].date)}</span>
      </figcaption>
    </figure>
  )
}

interface LineProps {
  points: Point[]
  target?: number
  color: string
  label: string
  unit: string
}

/** Weight over time. Days without an entry are skipped; the dashed line is the target. */
export function LineChart({ points, target, color, label, unit }: LineProps) {
  const W = 320
  const H = 130
  const LEFT = 34
  const RIGHT = 8
  const PAD_Y = 12

  const vals = points.map((p) => p.value).filter((v): v is number => v !== null)
  if (vals.length === 0) return null

  let lo = Math.min(...vals, target ?? Infinity)
  let hi = Math.max(...vals, target ?? -Infinity)
  if (hi - lo < 1) {
    lo -= 0.5
    hi += 0.5
  }
  const pad = (hi - lo) * 0.15
  lo -= pad
  hi += pad

  const n = points.length
  const x = (i: number) => LEFT + (n === 1 ? (W - LEFT - RIGHT) / 2 : (i / (n - 1)) * (W - LEFT - RIGHT))
  const y = (v: number) => PAD_Y + (1 - (v - lo) / (hi - lo)) * (H - PAD_Y * 2)

  const logged = points.map((p, i) => (p.value === null ? null : { x: x(i), y: y(p.value), p })).filter((v): v is NonNullable<typeof v> => v !== null)
  const path = logged.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ')

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full text-ink">
        {target !== undefined && (
          <line x1={LEFT} x2={W - RIGHT} y1={y(target)} y2={y(target)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="4 4" />
        )}
        <text x={0} y={PAD_Y + 3} fontSize={10} fill="currentColor" opacity={0.65}>
          {(hi - pad).toFixed(1)}
        </text>
        <text x={0} y={H - PAD_Y + 3} fontSize={10} fill="currentColor" opacity={0.65}>
          {(lo + pad).toFixed(1)}
        </text>
        {logged.length > 1 && <path d={path} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />}
        {logged.map((pt) => (
          <circle key={pt.p.date} cx={pt.x} cy={pt.y} r={3.5} fill={color}>
            <title>{`${formatDay(pt.p.date)}: ${pt.p.value} ${unit}`}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="mt-1 flex justify-between pl-[10%] text-xs text-ink-mute">
        <span>{formatShort(points[0].date)}</span>
        <span>{formatShort(points[points.length - 1].date)}</span>
      </figcaption>
    </figure>
  )
}
