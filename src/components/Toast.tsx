import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { hapticError, hapticTap } from '@/lib/haptics'

type Kind = 'info' | 'success' | 'error'

interface ToastOptions {
  actionLabel?: string
  onAction?: () => void
  durationMs?: number
}

interface ToastItem {
  id: number
  text: string
  kind: Kind
  actionLabel?: string
  onAction?: () => void
}

interface ToastApi {
  show: (text: string, kind?: Kind, options?: ToastOptions) => void
}

const ToastContext = createContext<ToastApi | null>(null)
let nextId = 1

function StatusIcon({ kind }: { kind: Kind }) {
  if (kind === 'error') {
    return (
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/20 text-white" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
          <path d="M12 7v6" />
          <circle cx="12" cy="17" r="0.8" fill="currentColor" />
        </svg>
      </span>
    )
  }
  return (
    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-400/20 text-emerald-300" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 13l4 4L19 7" />
      </svg>
    </span>
  )
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.filter((t) => t.id !== id))
  }, [])

  const show = useCallback(
    (text: string, kind: Kind = 'success', options?: ToastOptions) => {
      const id = nextId++
      if (kind === 'error') hapticError()
      setItems((list) => [
        ...list.slice(-1),
        { id, text, kind, actionLabel: options?.actionLabel, onAction: options?.onAction },
      ])
      const ms = options?.durationMs ?? (kind === 'error' ? 4800 : options?.onAction ? 4200 : 3000)
      window.setTimeout(() => dismiss(id), ms)
    },
    [dismiss],
  )

  const api = useMemo(() => ({ show }), [show])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-[70] flex flex-col items-center gap-2 px-4"
      >
        <AnimatePresence mode="popLayout">
          {items.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -18, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              role={t.kind === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-full py-2.5 pl-3 pr-4 text-sm font-semibold shadow-[0_12px_32px_rgba(12,10,36,0.32)] ring-1 backdrop-blur-md ${
                t.kind === 'error'
                  ? 'bg-heart-dark/95 text-white ring-white/15'
                  : 'bg-night/95 text-white ring-white/10'
              }`}
            >
              <StatusIcon kind={t.kind} />
              <span className="leading-snug">{t.text}</span>
              {t.actionLabel && t.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    hapticTap()
                    t.onAction?.()
                    dismiss(t.id)
                  }}
                  className="ml-1 shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold text-white transition hover:bg-white/25 active:scale-95"
                >
                  {t.actionLabel}
                </button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}