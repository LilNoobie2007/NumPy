import { useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useForm, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { motion } from 'framer-motion'
import { useAuth } from '@/app/AuthProvider'
import { useProfile } from '@/app/useProfile'
import { Splash } from '@/components/Splash'
import { latestAdultDob, todayISO, userTimeZone } from '@/lib/dates'
import { ageFromDob, isPositive, suggestSteps, suggestTargetWeightKg, suggestWaterMl } from '@/lib/goals'
import { onboardingSchema, stepSchemas, type OnboardingValues } from '@/lib/schemas'
import { supabase } from '@/lib/supabase'

const STEP_TITLES = ['What should we call you?', 'A few details', 'Your daily goals', 'How should NumPy talk to you?']

export default function Onboarding() {
  const { session } = useAuth()
  const { data: profile, isLoading } = useProfile()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [step, setStep] = useState(0)
  const stepRef = useRef(0)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  // Each step is validated against its own schema; the whole form is checked again on save.
  const resolver = useMemo<Resolver<OnboardingValues>>(
    () =>
      ((values: unknown, context: unknown, options: unknown) =>
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (zodResolver(stepSchemas[stepRef.current]) as any)(values, context, options)) as Resolver<OnboardingValues>,
    [],
  )

  const form = useForm<OnboardingValues>({
    resolver,
    mode: 'onTouched',
    defaultValues: { name: '', dob: '', tone: 'roast', tracksPeriods: false },
  })
  const { register, setValue, formState } = form
  const errors = formState.errors

  const [name, dob, heightCm, weightKg, tone] = form.watch(['name', 'dob', 'heightCm', 'weightKg', 'tone'])

  if (isLoading) return <Splash />
  if (profile?.onboarding_done) return <Navigate to="/app" replace />

  const age = dob ? ageFromDob(dob) : NaN
  const sugTarget = isPositive(heightCm) && isPositive(weightKg) ? suggestTargetWeightKg(heightCm, weightKg) : null
  const sugWater = isPositive(weightKg) ? suggestWaterMl(weightKg) : null
  const sugSteps = suggestSteps(age)
  const firstName = name?.trim() ? name.trim().split(' ')[0] : 'Hey'

  const fillSuggestion = (field: 'targetWeightKg' | 'waterMl' | 'steps', value: number | null) => {
    if (value === null) return
    setValue(field, value, { shouldValidate: true, shouldDirty: true })
  }

  async function next() {
    const ok = await form.trigger()
    if (!ok) return
    if (step < STEP_TITLES.length - 1) {
      stepRef.current = step + 1
      setStep(step + 1)
      return
    }
    await save()
  }

  function back() {
    stepRef.current = Math.max(0, step - 1)
    setStep(stepRef.current)
    setSaveError(null)
  }

  async function save() {
    if (!session) return
    const parsed = onboardingSchema.safeParse(form.getValues())
    if (!parsed.success) {
      setSaveError('Some details look off. Go back and check them.')
      return
    }
    const v = parsed.data
    const uid = session.user.id
    setSaving(true)
    setSaveError(null)

    try {
      // Written in an order that is safe to retry: onboarding_done flips last.
      const p = await supabase.from('profiles').upsert({
        id: uid,
        name: v.name,
        dob: v.dob,
        height_cm: v.heightCm,
        timezone: userTimeZone(),
        tone: v.tone,
        tracks_periods: v.tracksPeriods,
        onboarding_done: false,
      })
      if (p.error) throw p.error

      const g = await supabase.from('goals').upsert(
        [
          { user_id: uid, metric: 'weight', target_value: v.targetWeightKg, start_value: v.weightKg },
          { user_id: uid, metric: 'water', target_value: v.waterMl },
          { user_id: uid, metric: 'steps', target_value: v.steps },
        ],
        { onConflict: 'user_id,metric' },
      )
      if (g.error) throw g.error

      const w = await supabase
        .from('weight_logs')
        .upsert({ user_id: uid, log_date: todayISO(), weight_kg: v.weightKg }, { onConflict: 'user_id,log_date' })
      if (w.error) throw w.error

      const done = await supabase.from('profiles').update({ onboarding_done: true }).eq('id', uid)
      if (done.error) throw done.error

      await queryClient.invalidateQueries({ queryKey: ['profile'] })
      navigate('/app', { replace: true })
    } catch {
      setSaveError("We couldn't save your details. Check your connection and try again.")
    } finally {
      setSaving(false)
    }
  }

  const isLast = step === STEP_TITLES.length - 1

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-5 py-8">
      <div aria-hidden="true" className="flex gap-1.5">
        {STEP_TITLES.map((_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? 'bg-heart-deep' : 'bg-ink/15'}`} />
        ))}
      </div>
      <p className="mt-3 text-sm font-semibold text-ink-mute">
        Step {step + 1} of {STEP_TITLES.length}
      </p>

      <motion.form
        key={step}
        initial={{ opacity: 0, x: 18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.25 }}
        className="mt-2 flex flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          void next()
        }}
        noValidate
      >
        <h1 className="text-3xl font-extrabold">{STEP_TITLES[step]}</h1>

        <div className="mt-6 space-y-5">
          {step === 0 && (
            <div>
              <label htmlFor="name" className="field-label">
                Your name
              </label>
              <input
                id="name"
                type="text"
                autoComplete="given-name"
                autoFocus
                maxLength={40}
                placeholder="Aarav"
                className="field-input"
                aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'err-name' : undefined}
                {...register('name')}
              />
              {errors.name ? (
                <p role="alert" className="field-error" id="err-name">
                  {errors.name.message}
                </p>
              ) : (
                <p className="field-hint">Your partner will see this name, and so will your reminders.</p>
              )}
            </div>
          )}

          {step === 1 && (
            <>
              <div>
                <label htmlFor="dob" className="field-label">
                  Date of birth
                </label>
                <input
                  id="dob"
                  type="date"
                  min="1900-01-01"
                  max={latestAdultDob()}
                  className="field-input"
                  aria-invalid={errors.dob ? true : undefined}
            aria-describedby={errors.dob ? 'err-dob' : undefined}
                  {...register('dob')}
                />
                {errors.dob && (
                  <p role="alert" className="field-error" id="err-dob">
                    {errors.dob.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="heightCm" className="field-label">
                    Height (cm)
                  </label>
                  <input
                    id="heightCm"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    placeholder="165"
                    className="field-input"
                    aria-invalid={errors.heightCm ? true : undefined}
            aria-describedby={errors.heightCm ? 'err-heightCm' : undefined}
                    {...register('heightCm', { valueAsNumber: true })}
                  />
                  {errors.heightCm && (
                    <p role="alert" className="field-error" id="err-heightCm">
                      {errors.heightCm.message}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="weightKg" className="field-label">
                    Weight (kg)
                  </label>
                  <input
                    id="weightKg"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    placeholder="60"
                    className="field-input"
                    aria-invalid={errors.weightKg ? true : undefined}
            aria-describedby={errors.weightKg ? 'err-weightKg' : undefined}
                    {...register('weightKg', { valueAsNumber: true })}
                  />
                  {errors.weightKg && (
                    <p role="alert" className="field-error" id="err-weightKg">
                      {errors.weightKg.message}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="targetWeightKg" className="field-label">
                  Target weight (kg)
                </label>
                <input
                  id="targetWeightKg"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  placeholder={sugTarget ? `NumPy suggests ${sugTarget} kg` : 'Fill in height and weight first'}
                  className="field-input"
                  aria-invalid={errors.targetWeightKg ? true : undefined}
            aria-describedby={errors.targetWeightKg ? 'err-targetWeightKg' : undefined}
                  {...register('targetWeightKg', { valueAsNumber: true })}
                />
                {errors.targetWeightKg ? (
                  <p role="alert" className="field-error" id="err-targetWeightKg">
                    {errors.targetWeightKg.message}
                  </p>
                ) : (
                  sugTarget && (
                    <button
                      type="button"
                      className="mt-1 min-h-[44px] text-sm font-semibold underline underline-offset-4"
                      onClick={() => fillSuggestion('targetWeightKg', sugTarget)}
                    >
                      Use {sugTarget} kg
                    </button>
                  )
                )}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <label htmlFor="waterMl" className="field-label">
                  Water per day (ml)
                </label>
                <input
                  id="waterMl"
                  type="number"
                  inputMode="numeric"
                  step="50"
                  placeholder={sugWater ? `NumPy suggests ${sugWater} ml` : 'For example 2500'}
                  className="field-input"
                  aria-invalid={errors.waterMl ? true : undefined}
            aria-describedby={errors.waterMl ? 'err-waterMl' : undefined}
                  {...register('waterMl', { valueAsNumber: true })}
                />
                {errors.waterMl ? (
                  <p role="alert" className="field-error" id="err-waterMl">
                    {errors.waterMl.message}
                  </p>
                ) : (
                  sugWater && (
                    <button
                      type="button"
                      className="mt-1 min-h-[44px] text-sm font-semibold underline underline-offset-4"
                      onClick={() => fillSuggestion('waterMl', sugWater)}
                    >
                      Use {sugWater.toLocaleString('en-IN')} ml
                    </button>
                  )
                )}
              </div>

              <div>
                <label htmlFor="steps" className="field-label">
                  Steps per day
                </label>
                <input
                  id="steps"
                  type="number"
                  inputMode="numeric"
                  step="500"
                  placeholder={`NumPy suggests ${sugSteps.toLocaleString('en-IN')} steps`}
                  className="field-input"
                  aria-invalid={errors.steps ? true : undefined}
            aria-describedby={errors.steps ? 'err-steps' : undefined}
                  {...register('steps', { valueAsNumber: true })}
                />
                {errors.steps ? (
                  <p role="alert" className="field-error" id="err-steps">
                    {errors.steps.message}
                  </p>
                ) : (
                  <button
                    type="button"
                    className="mt-1 min-h-[44px] text-sm font-semibold underline underline-offset-4"
                    onClick={() => fillSuggestion('steps', sugSteps)}
                  >
                    Use {sugSteps.toLocaleString('en-IN')} steps
                  </button>
                )}
              </div>
              <p className="field-hint">You can change any goal later in Settings.</p>
            </>
          )}

          {step === 3 && (
            <>
              <fieldset>
                <legend className="sr-only">Reminder style</legend>
                <div className="space-y-3">
                  {(
                    [
                      { value: 'roast', title: 'Roast me', example: `${firstName}, skipping lunch again? Your body is noticing 👀` },
                      { value: 'gentle', title: 'Keep it gentle', example: `${firstName}, a lunch break could make your afternoon easier.` },
                    ] as const
                  ).map((opt) => (
                    <label key={opt.value} className="block cursor-pointer">
                      <input type="radio" value={opt.value} className="peer sr-only" {...register('tone')} />
                      <span className="block rounded-2xl border-2 border-ink/15 bg-surface p-4 transition peer-checked:border-ink peer-checked:bg-surface peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-violet">
                        <span className="block font-semibold">{opt.title}</span>
                        <span className="mt-1 block text-sm text-ink-mute">{opt.example}</span>
                      </span>
                    </label>
                  ))}
                </div>
                {tone === 'roast' && (
                  <p className="field-hint">Playful teasing about habits, never about your body.</p>
                )}
              </fieldset>

              <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-surface p-4">
                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#D6204A]" {...register('tracksPeriods')} />
                <span>
                  <span className="block font-semibold">Track my periods</span>
                  <span className="mt-0.5 block text-sm text-ink-mute">
                    Optional. Your partner sees period data only if you choose to share it later.
                  </span>
                </span>
              </label>
            </>
          )}
        </div>

        {saveError && (
          <p role="alert" className="field-error mt-4">
            {saveError}
          </p>
        )}

        <div className="mt-auto flex gap-3 pt-8">
          {step > 0 && (
            <button type="button" className="btn-quiet" onClick={back} disabled={saving}>
              Back
            </button>
          )}
          <button type="submit" className="btn-primary flex-1" disabled={saving}>
            {isLast ? (saving ? 'Saving' : 'Finish setup') : 'Continue'}
          </button>
        </div>
      </motion.form>
    </div>
  )
}
