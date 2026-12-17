import { useRef, useState, type PointerEvent } from 'react'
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
  selectedDate?: string | null
  onSelect?: (point: Point | null) => void
}

/** One bar per day. Solid bars reached the goal, lighter bars didn't. Tap or drag to inspect any day. */
export function BarChart({ points, goal, color, label, selectedDate, onSelect }: BarProps) {
  const [internalDate, setInternalDate] = useState<string | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<{ startX: number; moved: boolean; wasSelected: boolean } | null>(null)

  if (points.length === 0) return null

  const activeDate = onSelect ? (selectedDate ?? null) : internalDate
  const pick = (pt: Point | null) => {
    if (onSelect) onSelect(pt)
    else setInternalDate(pt?.date ?? null)
  }

  const W = 320
  const H = 124
  const TOP = 10
  const max = Math.max(goal * 1.15, ...points.map((p) => p.value ?? 0), 1)
  const slot = W / points.length
  const barW = Math.max(3, Math.min(28, slot * 0.64))
  const y = (v: number) => H - (v / max) * (H - TOP)

  const selectedIdx = activeDate ? points.findIndex((p) => p.date === activeDate) : -1

  function indexFromClientX(clientX: number): number {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return 0
    const relX = ((clientX - rect.left) / rect.width) * W
    return Math.max(0, Math.min(points.length - 1, Math.floor(relX / slot)))
  }

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    const idx = indexFromClientX(e.clientX)
    const pt = points[idx]
    const wasSelected = activeDate === pt.date
    dragRef.current = { startX: e.clientX, moved: false, wasSelected }
    if (!wasSelected) pick(pt)
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    const d = dragRef.current
    if (!d) return
    if (Math.abs(e.clientX - d.startX) > 6) d.moved = true
    if (!d.moved) return
    const idx = indexFromClientX(e.clientX)
    const pt = points[idx]
    if (pt.date !== activeDate) pick(pt)
  }

  function onPointerUp() {
    const d = dragRef.current
    dragRef.current = null
    if (d && !d.moved && d.wasSelected) pick(null)
  }

  return (
    <figure data-no-swipe>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          dragRef.current = null
        }}
        style={{ touchAction: 'pan-y' }}
        className="h-auto w-full cursor-pointer select-none text-ink"
      >
        {selectedIdx !== -1 && (
          <rect x={selectedIdx * slot} y={0} width={slot} height={H} rx={6} fill="currentColor" opacity={0.09} />
        )}

        <line x1={0} x2={W} y1={y(goal)} y2={y(goal)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="4 4" />

        {points.map((p, i) => {
          const isSelected = i === selectedIdx
          const cx = i * slot + slot / 2
          const val = p.value ?? 0

          if (val <= 0) {
            return isSelected ? <circle key={p.date} cx={cx} cy={H - 4} r={3} fill={color} opacity={0.75} /> : null
          }

          const baseOpacity = val >= goal ? 1 : 0.5
          const barOpacity = selectedIdx === -1 ? baseOpacity : isSelected ? 1 : baseOpacity * 0.45

          return (
            <rect
              key={p.date}
              x={i * slot + (slot - barW) / 2}
              y={y(val)}
              width={barW}
              height={Math.max(2, H - y(val))}
              rx={Math.min(4, barW / 2)}
              fill={color}
              opacity={barOpacity}
              stroke={isSelected ? 'currentColor' : undefined}
              strokeOpacity={isSelected ? 0.55 : undefined}
              strokeWidth={isSelected ? 1.5 : undefined}
            >
              <title>{`${formatDay(p.date)}: ${fmt(val)}`}</title>
            </rect>
          )
        })}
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
  /** Optional smooth rolling trendline (e.g., 7-day moving average) */
  trend?: Point[]
  target?: number
  color: string
  label: string
  unit: string
  selectedDate?: string | null
  onSelect?: (point: Point | null) => void
}

/** Weight over time with optional 7-day moving average ribbon. Tap or drag to inspect. */
export function LineChart({ points, trend, target, color, label, unit, selectedDate, onSelect }: LineProps) {
  const [internalDate, setInternalDate] = useState<string | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<{ startX: number; moved: boolean; wasSelected: boolean } | null>(null)

  const vals = points.map((p) => p.value).filter((v): v is number => v !== null)
  if (vals.length === 0) return null

  const trendVals = (trend ?? []).map((p) => p.value).filter((v): v is number => v !== null)
  const activeDate = onSelect ? (selectedDate ?? null) : internalDate
  const pick = (pt: Point | null) => {
    if (onSelect) onSelect(pt)
    else setInternalDate(pt?.date ?? null)
  }

  const W = 320
  const H = 132
  const LEFT = 34
  const RIGHT = 8
  const PAD_Y = 12

  let lo = Math.min(...vals, ...trendVals, target ?? Infinity)
  let hi = Math.max(...vals, ...trendVals, target ?? -Infinity)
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

  const logged = points
    .map((p, i) => (p.value === null ? null : { x: x(i), y: y(p.value), p }))
    .filter((v): v is NonNullable<typeof v> => v !== null)

  const trendPts = (trend ?? [])
    .map((p, i) => (p.value === null ? null : { x: x(i), y: y(p.value) }))
    .filter((v): v is NonNullable<typeof v> => v !== null)

  const path = logged.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ')
  const trendPath = trendPts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ')
  const selectedPt = activeDate ? (logged.find((pt) => pt.p.date === activeDate) ?? null) : null

  function nearestFromClientX(clientX: number) {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return logged[0]
    const relX = ((clientX - rect.left) / rect.width) * W
    let best = logged[0]
    let bestDist = Math.abs(best.x - relX)
    for (let i = 1; i < logged.length; i++) {
      const dist = Math.abs(logged[i].x - relX)
      if (dist < bestDist) {
        best = logged[i]
        bestDist = dist
      }
    }
    return best
  }

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    const nearest = nearestFromClientX(e.clientX)
    const wasSelected = activeDate === nearest.p.date
    dragRef.current = { startX: e.clientX, moved: false, wasSelected }
    if (!wasSelected) pick(nearest.p)
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    const d = dragRef.current
    if (!d) return
    if (Math.abs(e.clientX - d.startX) > 6) d.moved = true
    if (!d.moved) return
    const nearest = nearestFromClientX(e.clientX)
    if (nearest.p.date !== activeDate) pick(nearest.p)
  }

  function onPointerUp() {
    const d = dragRef.current
    dragRef.current = null
    if (d && !d.moved && d.wasSelected) pick(null)
  }

  return (
    <figure data-no-swipe>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          dragRef.current = null
        }}
        style={{ touchAction: 'pan-y' }}
        className="h-auto w-full cursor-pointer select-none text-ink"
      >
        {target !== undefined && (
          <line x1={LEFT} x2={W - RIGHT} y1={y(target)} y2={y(target)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="4 4" />
        )}

        {selectedPt && (
          <line
            x1={selectedPt.x}
            x2={selectedPt.x}
            y1={PAD_Y}
            y2={H - PAD_Y}
            stroke="currentColor"
            strokeOpacity={0.3}
            strokeDasharray="3 3"
          />
        )}

        <text x={0} y={PAD_Y + 3} fontSize={10} fill="currentColor" opacity={0.65}>
          {(hi - pad).toFixed(1)}
        </text>
        <text x={0} y={H - PAD_Y + 3} fontSize={10} fill="currentColor" opacity={0.65}>
          {(lo + pad).toFixed(1)}
        </text>

        {/* Smooth 7-day moving average line */}
        {trendPts.length > 1 && (
          <path d={trendPath} fill="none" stroke={color} strokeOpacity={0.32} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
        )}

        {logged.length > 1 && <path d={path} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />}

        {logged.map((pt) => {
          const isSelected = selectedPt?.p.date === pt.p.date
          return (
            <g key={pt.p.date}>
              {isSelected && <circle cx={pt.x} cy={pt.y} r={8} fill={color} opacity={0.22} />}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isSelected ? 4.8 : 3.4}
                fill={color}
                opacity={selectedPt && !isSelected ? 0.55 : 1}
                stroke={isSelected ? 'rgb(var(--surface))' : undefined}
                strokeWidth={isSelected ? 2 : undefined}
              >
                <title>{`${formatDay(pt.p.date)}: ${pt.p.value} ${unit}`}</title>
              </circle>
            </g>
          )
        })}
      </svg>
      <figcaption className="mt-1 flex justify-between pl-[10%] text-xs text-ink-mute">
        <span>{formatShort(points[0].date)}</span>
        <span>{formatShort(points[points.length - 1].date)}</span>
      </figcaption>
    </figure>
  )
}