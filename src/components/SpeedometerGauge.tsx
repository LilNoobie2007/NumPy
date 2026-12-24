import { useEffect } from 'react'
import { motion, useSpring, useTransform } from 'framer-motion'

const START_DEG = -120
const END_DEG = 120
const SWEEP_DEG = END_DEG - START_DEG // 240° classic cockpit arc

function degToRad(degFromTop: number): number {
  return ((degFromTop - 90) * Math.PI) / 180
}

function polar(cx: number, cy: number, r: number, degFromTop: number) {
  const rad = degToRad(degFromTop)
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

function arcPath(cx: number, cy: number, r: number, fromDeg: number, toDeg: number): string {
  const start = polar(cx, cy, r, fromDeg)
  const end = polar(cx, cy, r, toDeg)
  const largeArc = toDeg - fromDeg > 180 ? 1 : 0
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`
}

export interface SpeedometerGaugeProps {
  label: string
  value: number
  min?: number
  max: number
  displayValue: string
  unit?: string
  subtitle?: string
  accentColor: string
  /** Value at which the dial enters the redline / overdrive zone */
  redlineFrom?: number
  /** Custom color for the overdrive band (defaults to emerald for goal overdrive) */
  redlineColor?: string
  size?: 'hero' | 'compact'
  /** Scale tick labels (defaults to 0 / mid / max or custom) */
  tickLabels?: readonly string[]
}

export function SpeedometerGauge({
  label,
  value,
  min = 0,
  max,
  displayValue,
  unit,
  subtitle,
  accentColor,
  redlineFrom,
  redlineColor = '#10B981',
  size = 'hero',
  tickLabels,
}: SpeedometerGaugeProps) {
  const span = Math.max(0.0001, max - min)
  const clampedRatio = Math.max(0, Math.min(1, (value - min) / span))
  const targetDeg = START_DEG + clampedRatio * SWEEP_DEG

  // Ignition sweep: always starts at dial zero on mount, then springs to live reading
  const needleDeg = useSpring(START_DEG, { stiffness: 78, damping: 14, mass: 0.9 })
  const arcRatio = useSpring(0, { stiffness: 78, damping: 16, mass: 0.9 })

  useEffect(() => {
    needleDeg.set(targetDeg)
    arcRatio.set(clampedRatio)
  }, [needleDeg, arcRatio, targetDeg, clampedRatio])

  const cx = 100
  const cy = 104
  const trackR = 76
  const needleTransform = useTransform(needleDeg, (deg) => `rotate(${deg.toFixed(2)} ${cx} ${cy})`)

  const fullTrack = arcPath(cx, cy, trackR, START_DEG, END_DEG)
  const hasRedline = redlineFrom !== undefined && redlineFrom < max && redlineFrom > min
  const redlineDeg = hasRedline ? START_DEG + ((redlineFrom - min) / span) * SWEEP_DEG : END_DEG
  const redlineTrack = hasRedline ? arcPath(cx, cy, trackR + 6, redlineDeg, END_DEG) : null

  const ticks = Array.from({ length: 21 }, (_, i) => {
    const frac = i / 20
    const deg = START_DEG + frac * SWEEP_DEG
    const major = i % 4 === 0
    const inner = polar(cx, cy, major ? 61 : 65, deg)
    const outer = polar(cx, cy, 70, deg)
    const inRedline = hasRedline && min + frac * span >= redlineFrom
    return { i, inner, outer, major, inRedline }
  })

  const isHero = size === 'hero'
  const labelPositions = tickLabels
    ? tickLabels.map((txt, idx) => {
        const frac = tickLabels.length === 1 ? 0 : idx / (tickLabels.length - 1)
        const deg = START_DEG + frac * SWEEP_DEG
        return { txt, ...polar(cx, cy, 50, deg) }
      })
    : []

  return (
    <div
      className={`relative flex flex-col items-center rounded-[26px] bg-[#13151F] ring-1 ring-white/[0.09] ${
        isHero ? 'px-4 pb-3.5 pt-3' : 'px-2.5 pb-2.5 pt-2'
      }`}
      style={{
        boxShadow: 'inset 0 1px 0 0 rgba(255,255,255,0.08), inset 0 -10px 24px rgba(0,0,0,0.45)',
      }}
    >
      <span
        className={`font-bold uppercase tracking-[0.14em] text-slate-400 ${
          isHero ? 'text-[10px]' : 'text-[9px]'
        }`}
      >
        {label}
      </span>

      <svg
        viewBox="0 0 200 170"
        className={`mt-1 w-full ${isHero ? 'max-w-[216px]' : 'max-w-[144px]'}`}
        role="img"
        aria-label={`${label}: ${displayValue}${unit ? ` ${unit}` : ''}${subtitle ? `, ${subtitle}` : ''}`}
      >
        {/* Subtle matte dial face */}
        <circle cx={cx} cy={cy} r={88} fill="#0E1018" stroke="rgba(255,255,255,0.06)" strokeWidth="1.2" />
        <circle cx={cx} cy={cy} r={84} fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="0.8" />

        {/* Base track */}
        <path
          d={fullTrack}
          fill="none"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth={isHero ? 7 : 6}
          strokeLinecap="butt"
        />

        {/* Optional redline / overdrive outer band */}
        {redlineTrack && (
          <path
            d={redlineTrack}
            fill="none"
            stroke={redlineColor}
            strokeWidth={3}
            strokeOpacity={0.85}
            strokeLinecap="butt"
          />
        )}

        {/* Active live sweep arc */}
        <motion.path
          d={fullTrack}
          fill="none"
          stroke={accentColor}
          strokeWidth={isHero ? 7 : 6}
          strokeLinecap="butt"
          style={{ pathLength: arcRatio, opacity: clampedRatio > 0.004 ? 1 : 0 }}
        />

        {/* Calibrated dial ticks */}
        {ticks.map((t) => (
          <line
            key={t.i}
            x1={t.inner.x}
            y1={t.inner.y}
            x2={t.outer.x}
            y2={t.outer.y}
            stroke={t.inRedline ? redlineColor : t.major ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.24)'}
            strokeWidth={t.major ? 1.8 : 1}
            strokeLinecap="round"
          />
        ))}

        {/* Optional numeric scale markers */}
        {isHero &&
          labelPositions.map((lp) => (
            <text
              key={lp.txt}
              x={lp.x}
              y={lp.y + 3}
              textAnchor="middle"
              fill="rgba(226,232,240,0.58)"
              fontSize="8.5"
              fontWeight="600"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {lp.txt}
            </text>
          ))}

        {/* Digital LCD readout bay */}
        <rect
          x={cx - 42}
          y={cy + 26}
          width={84}
          height={isHero ? 26 : 24}
          rx={6}
          fill="#07080D"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth="0.8"
        />
        <text
          x={cx}
          y={cy + (isHero ? 43 : 42)}
          textAnchor="middle"
          fill="#F8FAFC"
          fontSize={isHero ? 13 : 12}
          fontWeight="800"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {displayValue}
          {unit ? (
            <tspan fill="rgba(148,163,184,0.85)" fontSize="8.5" fontWeight="600">
              {` ${unit}`}
            </tspan>
          ) : null}
        </text>

        {/* Physical tapered needle (pure SVG rotate around pivot) */}
        <motion.g transform={needleTransform}>
          <polygon
            points={`${cx - 3.2},${cy + 12} ${cx + 3.2},${cy + 12} ${cx + 0.7},${cy - 64} ${cx - 0.7},${cy - 64}`}
            fill={accentColor}
          />
          <polygon
            points={`${cx - 1.2},${cy + 10} ${cx + 1.2},${cy + 10} ${cx},${cy - 62}`}
            fill="rgba(255,255,255,0.35)"
          />
        </motion.g>

        {/* Machined center hub cap */}
        <circle cx={cx} cy={cy} r={8.5} fill="#1E2230" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
        <circle cx={cx} cy={cy} r={3.5} fill={accentColor} />
      </svg>

      {subtitle && (
        <p className={`num mt-0.5 truncate text-center font-medium text-slate-400 ${isHero ? 'text-[11px]' : 'text-[10px]'}`}>
          {subtitle}
        </p>
      )}
    </div>
  )
}