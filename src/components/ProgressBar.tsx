import { motion } from 'framer-motion'
import { clamp01 } from '@/lib/progress'

interface Props {
  /** 0 to 1 */
  value: number
  color: string
  label: string
}

export function ProgressBar({ value, color, label }: Props) {
  const v = clamp01(value)
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      className="mt-3 h-3 w-full overflow-hidden rounded-full bg-ink/10"
    >
      <motion.div
        className="h-full rounded-full"
        style={{ backgroundColor: color }}
        initial={false}
        animate={{ width: `${v * 100}%` }}
        transition={{ type: 'spring', stiffness: 90, damping: 20 }}
      />
    </div>
  )
}
