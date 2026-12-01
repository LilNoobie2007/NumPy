import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '@/app/AuthProvider'
import { TripleHeart } from '@/components/TripleHeart'
import { emailSchema, otpSchema } from '@/lib/schemas'
import { supabase } from '@/lib/supabase'

const RESEND_SECONDS = 45

function friendlyError(message: string | undefined): string {
  const m = (message ?? '').toLowerCase()
  if (m.includes('rate') || m.includes('too many') || m.includes('seconds')) {
    return 'Too many tries. Wait a minute, then try again.'
  }
  return "That didn't work. Check the code, or ask for a new one."
}

export default function Login() {
  const { session } = useAuth()
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  if (session) return <Navigate to="/app" replace />

  async function sendCode(e?: FormEvent) {
    e?.preventDefault()
    if (busy) return
    const parsed = emailSchema.safeParse(email)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid email address')
      return
    }
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.auth.signInWithOtp({
      email: parsed.data,
      options: { shouldCreateUser: true },
    })
    setBusy(false)
    if (err) {
      setError(friendlyError(err.message))
      return
    }
    setEmail(parsed.data)
    setCode('')
    setStep('code')
    setCooldown(RESEND_SECONDS)
  }

  async function verify(token: string) {
    if (busy) return
    const parsed = otpSchema.safeParse(token)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter the 6-digit code')
      return
    }
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.auth.verifyOtp({ email, token: parsed.data, type: 'email' })
    setBusy(false)
    if (err) {
      setError(friendlyError(err.message))
      setCode('')
    }
    // On success AuthProvider receives the session and this page redirects.
  }

  function onCodeChange(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 6)
    setCode(digits)
    setError(null)
    if (digits.length === 6) void verify(digits)
  }

  return (
    <div className="mx-auto grid min-h-[100dvh] w-full max-w-md content-center gap-6 px-5 py-10">
      <Link to="/" className="flex items-center gap-2 justify-self-start" aria-label="NumPy home">
        <TripleHeart steps={1} water={1} weight={1} size={30} thickness={3.2} className="text-ink" />
        <span className="font-display text-2xl font-extrabold tracking-tight">NumPy</span>
      </Link>

      <motion.div
        key={step}
        initial={{ opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.25 }}
        className="rounded-3xl bg-surface p-6 shadow-[0_8px_30px_rgba(28,26,74,0.08)]"
      >
        {step === 'email' ? (
          <form onSubmit={(e) => void sendCode(e)} noValidate>
            <h1 className="text-3xl font-extrabold">Sign in with your email</h1>
            <p className="mt-2 text-ink-soft">We'll send a 6-digit code. No password needed.</p>

            <label htmlFor="email" className="field-label mt-6">
              Email address
            </label>
            <input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="you@example.com"
              className="field-input"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setError(null)
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'login-error' : undefined}
            />
            {error && (
              <p id="login-error" role="alert" className="field-error">
                {error}
              </p>
            )}

            <button type="submit" className="btn-primary mt-5 w-full" disabled={busy}>
              {busy ? 'Sending code' : 'Send code'}
            </button>
          </form>
        ) : (
          <div>
            <h1 className="text-3xl font-extrabold">Enter your code</h1>
            <p className="mt-2 text-ink-soft">
              We sent a 6-digit code to <span className="font-semibold text-ink">{email}</span>. It can take a
              minute. Check spam if it's missing.
            </p>

            <label htmlFor="code" className="field-label mt-6">
              6-digit code
            </label>
            <input
              id="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              placeholder="000000"
              className="field-input text-center font-display text-3xl font-bold tracking-[0.5em]"
              value={code}
              onChange={(e) => onCodeChange(e.target.value)}
              disabled={busy}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'login-error' : undefined}
              autoFocus
            />
            {error && (
              <p id="login-error" role="alert" className="field-error">
                {error}
              </p>
            )}

            <button type="button" className="btn-primary mt-5 w-full" disabled={busy || code.length < 6} onClick={() => void verify(code)}>
              {busy ? 'Checking code' : 'Sign in'}
            </button>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              <button
                type="button"
                className="min-h-[44px] font-semibold text-ink underline-offset-4 hover:underline"
                onClick={() => {
                  setStep('email')
                  setError(null)
                }}
              >
                Use a different email
              </button>
              <button
                type="button"
                className="min-h-[44px] font-semibold text-ink underline-offset-4 hover:underline disabled:text-ink-mute disabled:no-underline"
                disabled={cooldown > 0 || busy}
                onClick={() => void sendCode()}
              >
                {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
              </button>
            </div>
          </div>
        )}
      </motion.div>

      <p className="text-center text-sm text-ink-mute">
        New here? Entering your email creates your account.
      </p>

      <footer className="mt-2 border-t border-ink/10 pt-5 text-center text-xs text-ink-mute">
        <p className="font-medium text-ink-soft">NumPy · Health Tracking for Two</p>
        <p className="mt-1">© {new Date().getFullYear()} Kevin Makwana · NumPy. All rights reserved.</p>
      </footer>
    </div>
  )
}