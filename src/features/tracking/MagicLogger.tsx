import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useToast } from '@/components/Toast'
import { sparklePop } from '@/lib/confetti'
import { hapticSuccess, hapticTap } from '@/lib/haptics'
import type { ParsedItem } from '@/lib/magicParser'
import type { Actions, DayData } from '@/features/tracking/api'
import { useMagicParser } from '@/features/tracking/useMagicParser'

interface SpeechResultItem {
  transcript: string
}

interface SpeechEventLike {
  results: ArrayLike<ArrayLike<SpeechResultItem>>
}

interface SpeechErrorEventLike {
  error?: string
}

interface SpeechRecLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onstart: (() => void) | null
  onresult: ((e: SpeechEventLike) => void) | null
  onerror: ((e: SpeechErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechCtor = new () => SpeechRecLike

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const EXAMPLES = [
  '2 glass paani, lunch dal chawal, 30m walk',
  '6.5k steps, 1 sipper water, mood mast hai',
  '7.5h sleep, 1 cup chai, skipped breakfast',
] as const

export function MagicLogger({ day, actions }: { day: DayData; actions: Actions }) {
  const toast = useToast()
  const [text, setText] = useState('')
  const [dismissed, setDismissed] = useState<string[]>([])
  const [listening, setListening] = useState(false)
  const [saving, setSaving] = useState(false)
  const [exampleIdx, setExampleIdx] = useState(0)

  const inputRef = useRef<HTMLInputElement>(null)
  const recRef = useRef<SpeechRecLike | null>(null)
  const prefixRef = useRef('')

  const speechSupported = Boolean(getSpeechCtor())
  const parsed = useMagicParser(text)
  const activeItems = parsed.items.filter((item) => !dismissed.includes(item.id))

  useEffect(() => {
    if (text.trim() === '' && dismissed.length > 0) setDismissed([])
  }, [text, dismissed.length])

  useEffect(() => {
    return () => {
      recRef.current?.stop()
    }
  }, [])

  function startRecognition(lang: 'en-IN' | 'en-US') {
    const Ctor = getSpeechCtor()
    if (!Ctor) return

    try {
      const rec = new Ctor()
      rec.lang = lang
      rec.continuous = false
      rec.interimResults = true
      rec.maxAlternatives = 1

      rec.onstart = () => {
        setListening(true)
      }

rec.onresult = (e) => {
  const parts: string[] = []
  for (let i = 0; i < e.results.length; i++) {
    const t = e.results[i][0]?.transcript?.trim()
    if (t) parts.push(t)
  }
  const spoken = parts.join(' ').trim()
  const base = prefixRef.current
  setText(base && spoken ? `${base}, ${spoken}` : spoken || base)
}            

      rec.onerror = (e) => {
        const code = e?.error ?? 'unknown'
        setListening(false)

        if (code === 'aborted') return

        // Auto-fallback to en-US if the device doesn't have en-IN speech packs
        if (code === 'language-not-supported' && lang === 'en-IN') {
          startRecognition('en-US')
          return
        }

        if (code === 'not-allowed' || code === 'service-not-allowed') {
          toast.show('Mic blocked — allow Microphone in browser settings, or use your keyboard mic.', 'error')
          inputRef.current?.focus()
          return
        }

        if (code === 'network') {
          toast.show('This browser blocks web voice — tap your keyboard mic or type!', 'error')
          inputRef.current?.focus()
          return
        }

        if (code === 'audio-capture') {
          toast.show('No microphone detected on this device.', 'error')
          return
        }

        if (code === 'no-speech') {
          toast.show("Didn't hear anything — tap mic and speak right away.", 'error')
          return
        }

        toast.show(`Voice error (${code}) — try again or type it.`, 'error')
      }

      rec.onend = () => {
        setListening(false)
      }

      recRef.current = rec
      setListening(true)
      rec.start()
    } catch {
      setListening(false)
      toast.show('Mic could not start — use your keyboard mic or type.', 'error')
      inputRef.current?.focus()
    }
  }

  async function toggleVoice() {
    if (!speechSupported) {
      toast.show('Voice not supported here — use your keyboard mic or type.', 'error')
      inputRef.current?.focus()
      return
    }
    hapticTap()

    if (listening && recRef.current) {
      recRef.current.stop()
      setListening(false)
      return
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      toast.show('Voice needs internet — typing works offline!', 'error')
      inputRef.current?.focus()
      return
    }

    // Force Chrome/Safari to show the native Microphone permission popup
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        stream.getTracks().forEach((t) => t.stop())
      } catch {
        toast.show('Mic permission denied — allow Microphone in browser settings, or use your keyboard mic.', 'error')
        inputRef.current?.focus()
        return
      }
    }

    // Preserve any text already typed so voice appends cleanly
    prefixRef.current = text.trim()
    startRecognition('en-IN')
  }

  function applyExample() {
    hapticTap()
    setDismissed([])
    setText(EXAMPLES[exampleIdx])
    setExampleIdx((i) => (i + 1) % EXAMPLES.length)
  }

  async function saveAll() {
    if (saving || activeItems.length === 0) return
    setSaving(true)

    const wellnessPatch: Record<string, number> = {}
    const jobs: Promise<boolean>[] = []

    for (const item of activeItems) {
      if (item.kind === 'water') {
        jobs.push(actions.addWater(item.ml))
      } else if (item.kind === 'steps') {
        jobs.push(actions.setSteps(item.steps))
      } else if (item.kind === 'weight') {
        jobs.push(actions.setWeight(item.kg))
      } else if (item.kind === 'workout_minutes') {
        wellnessPatch.workout_minutes = item.minutes
      } else if (item.kind === 'sleep_hours') {
        wellnessPatch.sleep_hours = item.hours
      } else if (item.kind === 'caffeine_cups') {
        wellnessPatch.caffeine_cups = item.cups
      } else if (item.kind === 'meal') {
        const existing = day.food.find((f) => f.meal_type === item.meal)
        jobs.push(actions.setMeal({ meal: item.meal, ate: item.ate, note: item.note, existingId: existing?.id }))
      } else if (item.kind === 'snack') {
        jobs.push(actions.addSnack(item.note))
      } else if (item.kind === 'mood') {
        jobs.push(actions.setMood({ mood: item.mood, tags: day.mood?.tags ?? [], note: day.mood?.note ?? null }))
      }
    }

    if (Object.keys(wellnessPatch).length > 0) {
      jobs.push(actions.saveWellness(wellnessPatch))
    }

    const results = await Promise.all(jobs)
    setSaving(false)

    if (results.every(Boolean)) {
      const count = activeItems.length
      sparklePop({ x: 0.5, y: 0.35 })
      hapticSuccess()
      setText('')
      setDismissed([])
      toast.show(`Logged ${count} ${count === 1 ? 'item' : 'items'} in one tap!`)
    }
  }

  return (
    <section className="card !p-3.5" aria-label="Quick Hinglish logger">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && activeItems.length > 0) {
                e.preventDefault()
                void saveAll()
              }
            }}
            placeholder={listening ? 'Listening… speak now' : 'Say or type: "2 glass paani, 30m walk…"'}
            aria-label="Quick log in English or Hinglish"
            className="w-full rounded-2xl bg-chalk px-3.5 py-2.5 pr-8 text-sm text-ink placeholder:text-ink-mute focus:outline-none focus:ring-2 focus:ring-ink/25"
          />
          {text && (
            <button
              type="button"
              onClick={() => {
                setText('')
                setDismissed([])
              }}
              aria-label="Clear quick log"
              className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-xs text-ink-mute hover:bg-ink/10"
            >
              ×
            </button>
          )}
        </div>

        {speechSupported && (
          <button
            type="button"
            onClick={toggleVoice}
            aria-pressed={listening}
            aria-label={listening ? 'Stop voice logging' : 'Start voice logging'}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl transition active:scale-95 ${
              listening
                ? 'animate-pulse bg-heart-deep text-white ring-4 ring-heart-deep/25'
                : 'bg-ink text-chalk hover:opacity-90'
            }`}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0" />
              <path d="M12 18v3" />
            </svg>
          </button>
        )}
      </div>

      {text.trim() === '' && (
        <div className="mt-2 flex items-center justify-between gap-2 px-1">
          <span className="text-[11px] font-semibold text-ink-mute">
            {listening ? '🔴 Listening (tap mic to stop)' : 'Magic log · Hinglish & English'}
          </span>
          <button type="button" onClick={applyExample} className="text-[11px] font-semibold text-sea hover:underline">
            Try example ›
          </button>
        </div>
      )}

      <AnimatePresence initial={false}>
        {activeItems.length > 0 && (
          <motion.div
            key="magic-preview"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="mt-3 space-y-2.5 border-t border-ink/10 pt-3">
              <ul className="flex flex-wrap gap-1.5" aria-label="Detected items to save">
                {activeItems.map((item: ParsedItem) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        hapticTap()
                        setDismissed((cur) => [...cur, item.id])
                      }}
                      aria-label={`Remove ${item.label}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-chalk px-3 py-1 text-xs font-semibold text-ink transition hover:bg-ink/10 active:scale-95"
                    >
                      <span>{item.label}</span>
                      <span aria-hidden="true" className="text-ink-mute">
                        ×
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveAll()}
                className="btn-primary !min-h-[44px] w-full text-sm"
              >
                {saving ? 'Saving…' : `Save ${activeItems.length} ${activeItems.length === 1 ? 'item' : 'items'}`}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}