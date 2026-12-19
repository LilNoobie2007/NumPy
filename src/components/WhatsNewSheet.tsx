import { useEffect, useState } from 'react'
import { Sheet } from '@/components/Sheet'
import { hapticTap } from '@/lib/haptics'

const STORAGE_KEY = 'numpy_whats_new_m6'

export const WHATS_NEW_ITEMS = [
  {
    emoji: '✨',
    title: 'Micro-Habits Strip',
    desc: 'One-tap daily bubbles on Today for vitamins, skincare, stretching, or your own custom habits — with a mini celebration when you clear them all.',
  },
  {
    emoji: '🤝',
    title: 'Duo Streak & Co-op Pacts',
    desc: 'Track your shared Duo Streak and launch 5-day or 7-day Co-op Challenges together on the Partner tab.',
  },
  {
    emoji: '💌',
    title: 'Quick Pokes & Emoji Cheers',
    desc: 'Send one-tap water/walk pokes and emoji reactions straight to your partner with instant push notifications.',
  },
  {
    emoji: '🔐',
    title: 'Face ID & Fingerprint Passkeys',
    desc: 'Skip the 6-digit email code — add a passkey in Settings → Passkeys & sign-in for instant biometric login.',
  },
  {
    emoji: '🩺',
    title: 'Doctor-Ready PDF Report',
    desc: 'Export a clean 2-page 30 or 90-day health summary PDF in Settings → Your data & account, ready to share via WhatsApp, Mail, or Drive.',
  },
] as const

export function WhatsNewSheet() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) setOpen(true)
    } catch {
      // ignore storage errors in private mode
    }
  }, [])

  function dismiss() {
    hapticTap()
    try {
      localStorage.setItem(STORAGE_KEY, '1')
    } catch {
      // ignore
    }
    setOpen(false)
  }

  return (
    <Sheet open={open} onClose={dismiss} title="What's new in NumPy">
      <div className="space-y-4">
        <ul className="space-y-3">
          {WHATS_NEW_ITEMS.map((item) => (
            <li key={item.title} className="flex items-start gap-3 rounded-2xl bg-chalk/75 p-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface text-lg" aria-hidden="true">
                {item.emoji}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">{item.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">{item.desc}</p>
              </div>
            </li>
          ))}
        </ul>

        <button type="button" className="btn-primary w-full" onClick={dismiss}>
          Got it, let's go
        </button>
      </div>
    </Sheet>
  )
}