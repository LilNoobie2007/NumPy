import { motion } from 'framer-motion'
import { TripleHeart } from '@/components/TripleHeart'

export function Splash({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="grid min-h-[100dvh] place-items-center text-ink" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3">
        <motion.div
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <TripleHeart steps={1} water={1} weight={1} size={72} thickness={3} />
        </motion.div>
        <p className="text-sm font-medium text-ink-mute">{label}</p>
      </div>
    </div>
  )
}
