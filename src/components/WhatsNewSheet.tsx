import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Sheet } from '@/components/Sheet'
import { useToast } from '@/components/Toast'
import { sparklePop } from '@/lib/confetti'
import { hapticSuccess, hapticTap } from '@/lib/haptics'

const STORAGE_KEY = 'numpy_spotlight_v2'

type PermState = 'idle' | 'granted' | 'denied' | 'unsupported'

const SLIDES = [
  {
    eyebrow: 'VOICE & HINGLISH LOGGING',
    emoji: '🎙️',
    title: 'Say your whole day in one line',
    body: 'Speak or type naturally in English or Hinglish — like "2 glass paani, lunch dal chawal, 30m walk". Parsed privately on your phone with zero wait.',
    permission: 'mic' as const,
  },
  {
    eyebrow: 'TOGETHER IN REAL TIME',
    emoji: '💌',
    title: 'Duo streaks, co-op pacts & pokes',
    body: 'Launch 5-day or 7-day partner challenges, send quick hydration pokes, and cheer each other on with instant notifications.',
    permission: 'notifications' as const,
  },
  {
    eyebrow: 'SECURITY & CLINICAL EXPORT',
    emoji: '🩺',
    title: 'Face ID sign-in & Doctor-ready PDF',
    body: 'Sign in with a biometric passkey in Settings, and export an official 2-page 30 or 90-day health summary ready to share with any clinician.',
    permission: null,
  },
  {
    eyebrow: 'DESIGNED FOR EVERYDAY CALM',
    emoji: '✨',
    title: 'Offline-first & built for two',
    body: 'Every log saves instantly even without signal and syncs automatically once you are back online. Your data stays private and always exportable.',
    permission: null,
  },
] as const

function initialNotifState(): PermState {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission === 'granted') return 'granted'
  if (Notification.permission === 'denied') return 'denied'
  return 'idle'
}

function initialMicState(): PermState {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return 'unsupported'
  return 'idle'
}

export function WhatsNewSheet() {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [micState, setMicState] = useState<PermState>(initialMicState)
  const [notifState, setNotifState] = useState<PermState>(initialNotifState)
  const [requesting, setRequesting] = useState(false)

  useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) setOpen(true)
    } catch {
      // ignore private storage restrictions
    }
  }, [])

  function dismiss(celebrate = false) {
    hapticTap()
    try {
      localStorage.setItem(STORAGE_KEY, '1')
    } catch {
      // ignore
    }
    setOpen(false)
    if (celebrate) {
      sparklePop({ x: 0.5, y: 0.4 })
      hapticSuccess()
    }
  }

  async function requestMic() {
    if (requesting || micState === 'granted' || micState === 'unsupported') return
    hapticTap()
    setRequesting(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((t) => t.stop())
      setMicState('granted')
      hapticSuccess()
      toast.show('Microphone ready for voice logging.')
    } catch {
      setMicState('denied')
      toast.show('Microphone blocked — you can enable it anytime in browser settings.', 'error')
    } finally {
      setRequesting(false)
    }
  }

  async function requestNotif() {
    if (requesting || notifState === 'granted' || notifState === 'unsupported') return
    hapticTap()
    setRequesting(true)
    try {
      const res = await Notification.requestPermission()
      if (res === 'granted') {
        setNotifState('granted')
        hapticSuccess()
        toast.show('Notifications enabled! Fine-tune reminders anytime in Settings.')
      } else {
        setNotifState('denied')
        toast.show('Notifications off — you can allow them anytime in browser settings.', 'error')
      }
    } catch {
      setNotifState('denied')
      toast.show("Couldn't request notification permission here.", 'error')
    } finally {
      setRequesting(false)
    }
  }

  const current = SLIDES[step]
  const isLast = step === SLIDES.length - 1

  return (
    <Sheet open={open} onClose={() => dismiss(false)} title="Welcome to NumPy">
      <div className="space-y-5">
        {/* Progress bar + always-accessible Skip */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex gap-1.5" aria-label={`Step ${step + 1} of ${SLIDES.length}`}>
            {SLIDES.map((s, i) => (
              <span
                key={s.title}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === step ? 'w-7 bg-heart-deep' : i < step ? 'w-3 bg-ink/40' : 'w-2 bg-ink/15'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => dismiss(false)}
            className="rounded-full px-2.5 py-1 text-xs font-semibold text-ink-mute transition hover:bg-ink/5 hover:text-ink"
          >
            Skip
          </button>
        </div>

        {/* Animated Slide Body */}
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -18 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-3 rounded-3xl bg-chalk/75 p-4"
          >
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-surface text-2xl shadow-sm" aria-hidden="true">
                {current.emoji}
              </span>
              <span className="eyebrow">{current.eyebrow}</span>
            </div>

            <h3 className="text-xl font-extrabold text-ink">{current.title}</h3>
            <p className="text-sm leading-relaxed text-ink-soft">{current.body}</p>

            {/* Inline 1-tap Permission Action */}
            {current.permission === 'mic' && micState !== 'unsupported' && (
              <div className="pt-1">
                <button
                  type="button"
                  disabled={requesting || micState === 'granted'}
                  onClick={() => void requestMic()}
                  className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold transition active:scale-[0.98] ${
                    micState === 'granted'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-surface text-ink ring-1 ring-ink/15 hover:ring-ink/35'
                  }`}
                >
                  {micState === 'granted'
                    ? '✓ Microphone ready'
                    : requesting
                      ? 'Waiting for browser…'
                      : micState === 'denied'
                        ? 'Try enabling microphone again'
                        : 'Allow microphone for voice log'}
                </button>
              </div>
            )}

            {current.permission === 'notifications' && notifState !== 'unsupported' && (
              <div className="pt-1">
                <button
                  type="button"
                  disabled={requesting || notifState === 'granted'}
                  onClick={() => void requestNotif()}
                  className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold transition active:scale-[0.98] ${
                    notifState === 'granted'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-surface text-ink ring-1 ring-ink/15 hover:ring-ink/35'
                  }`}
                >
                  {notifState === 'granted'
                    ? '✓ Notifications enabled'
                    : requesting
                      ? 'Waiting for browser…'
                      : notifState === 'denied'
                        ? 'Try enabling notifications again'
                        : 'Allow notifications & partner pokes'}
                </button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Footer Controls */}
        <div className="flex items-center gap-2">
          {step > 0 && (
            <button
              type="button"
              onClick={() => {
                hapticTap()
                setStep((s) => Math.max(0, s - 1))
              }}
              className="btn-quiet !min-h-[48px] !px-5 text-sm"
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (isLast) dismiss(true)
              else {
                hapticTap()
                setStep((s) => s + 1)
              }
            }}
            className="btn-primary !min-h-[48px] flex-1 text-sm"
          >
            {isLast ? 'Start using NumPy' : 'Next'}
          </button>
        </div>
      </div>
    </Sheet>
  )
}