import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { hapticTap } from '@/lib/haptics'

export function CollapsibleCard({
  title,
  badge,
  defaultOpen = false,
  children,
}: {
  title: string
  badge?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <section className="card !p-0 overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          hapticTap()
          setOpen((v) => !v)
        }}
        className="flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left transition hover:bg-ink/[0.03] active:bg-ink/[0.06]"
      >
        <span className="truncate text-base font-bold text-ink">{title}</span>
        <span className="flex shrink-0 items-center gap-2">
          {badge}
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={`text-ink-mute transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="border-t border-ink/10 px-4 pb-4 pt-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}