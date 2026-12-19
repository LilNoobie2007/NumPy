import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/app/AuthProvider'
import { useProfile } from '@/app/useProfile'
import { triggerAppTour } from '@/components/AppTour'
import { useToast } from '@/components/Toast'
import { todayISO } from '@/lib/dates'
import { ageFromDob, isPositive, suggestSteps, suggestTargetWeightKg, suggestWaterMl } from '@/lib/goals'
import { hhmm } from '@/lib/notifications'
import { settingsSchema, type SettingsValues } from '@/lib/schemas'
import { supabase } from '@/lib/supabase'
import { useThemePref } from '@/lib/theme'
import type { Profile } from '@/lib/types'
import { useGoals, useLatestWeight, type Goals } from '@/features/tracking/api'
import { pendingCount } from '@/lib/offline/store'
import { flush, useSyncStatus } from '@/lib/offline/sync'
import { ReminderSettings } from '@/features/notifications/ReminderSettings'
import { DataSection } from '@/features/settings/DataSection'
import { AppearanceSection } from '@/features/settings/AppearanceSection'
import { PasskeysSection } from '@/features/settings/PasskeysSection'
import { AppSyncSection, useSyncTokenInfo } from '@/features/settings/AppSyncSection'

type SectionId = 'you' | 'goals' | 'reminders' | 'tracking' | 'sync' | 'security' | 'appearance' | 'data'

const SECTION_TITLES: Record<SectionId, string> = {
  you: 'You',
  goals: 'Daily goals',
  reminders: 'Reminders & style',
  tracking: 'Tracking',
  sync: 'App sync',
  security: 'Passkeys & sign-in',
  appearance: 'Appearance',
  data: 'Your data & account',
}

const THEME_LABELS = {
  system: 'Match my device',
  light: 'Light',
  dark: 'Dark',
} as const

function isSection(v: string | null): v is SectionId {
  return v !== null && v in SECTION_TITLES
}

function ChevronRight() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-ink-mute">
      <path d="M9 6l6 6-6 6" />
    </svg>
  )
}

function BackHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-ink/15 bg-surface px-4 text-sm font-semibold text-ink transition hover:border-ink/35 active:scale-[0.98]"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 6l-6 6 6 6" />
        </svg>
        Settings
      </button>
      <h1 className="truncate text-2xl font-extrabold">{title}</h1>
    </div>
  )
}

function HubRow({ title, subtitle, onClick, icon }: { title: string; subtitle: string; onClick: () => void; icon: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition first:rounded-t-3xl last:rounded-b-3xl hover:bg-ink/[0.04] active:bg-ink/[0.08]"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-ink/[0.07] text-ink">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block truncate text-sm text-ink-mute">{subtitle}</span>
      </span>
      <ChevronRight />
    </button>
  )
}

export default function Settings() {
  const { data: profile, isLoading: pLoading } = useProfile()
  const goals = useGoals()
  const latest = useLatestWeight(todayISO())

  if (pLoading || goals.isLoading || latest.isLoading) {
    return <div role="status" aria-busy="true" aria-label="Loading settings" className="h-64 animate-pulse rounded-3xl bg-ink/5" />
  }
  if (!profile || !goals.data) {
    return (
      <div className="card text-center" role="alert">
        <h1 className="text-xl font-bold">Couldn't load your settings</h1>
        <p className="mt-1 text-ink-soft">Check your connection, then try again.</p>
        <button type="button" className="btn-ink mt-4" onClick={() => void goals.refetch()}>
          Try again
        </button>
      </div>
    )
  }
  return <SettingsHub profile={profile} goals={goals.data} latestWeight={latest.data?.weight_kg ?? null} />
}

function SettingsHub({ profile, goals, latestWeight }: { profile: Profile; goals: Goals; latestWeight: number | null }) {
  const { session, signOut } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const themePref = useThemePref()
  const syncInfo = useSyncTokenInfo()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawSection = searchParams.get('section')
  const section: SectionId | null = isSection(rawSection) ? rawSection : null

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const { pending } = useSyncStatus()
  const [confirmSignOut, setConfirmSignOut] = useState(false)

  useEffect(() => {
    setSaveError(null)
    window.scrollTo(0, 0)
  }, [section])

  const resolver = useMemo(() => zodResolver(settingsSchema(profile.height_cm)), [profile.height_cm])
  const form = useForm<SettingsValues>({
    resolver,
    mode: 'onTouched',
    defaultValues: {
      name: profile.name,
      targetWeightKg: goals.weight?.target,
      waterMl: goals.water,
      steps: goals.steps,
      tone: profile.tone,
      tracksPeriods: profile.tracks_periods,
      periodPredictions: profile.period_predictions,
    },
  })
  const { register, formState } = form
  const errors = formState.errors
  const tracksPeriods = form.watch('tracksPeriods')

  const uid = session?.user.id
  const age = ageFromDob(profile.dob)
  const sugTarget = latestWeight !== null ? suggestTargetWeightKg(profile.height_cm, latestWeight) : null
  const sugWater = latestWeight !== null ? suggestWaterMl(latestWeight) : null
  const sugSteps = suggestSteps(age)

  function openSection(id: SectionId) {
    setSearchParams({ section: id })
  }

  function closeSection() {
    setSearchParams({})
  }

  /** Changes made offline live on this device only, so try to send them before signing out. */
  async function trySignOut() {
    if (pending > 0) {
      await flush()
      if (pendingCount() > 0) {
        setConfirmSignOut(true)
        return
      }
    }
    await signOut()
  }

  async function saveYou() {
    if (!uid) return
    const ok = await form.trigger('name')
    if (!ok) return
    setSaving(true)
    setSaveError(null)
    try {
      const { error } = await supabase.from('profiles').update({ name: form.getValues('name').trim() }).eq('id', uid)
      if (error) throw error
      await qc.invalidateQueries({ queryKey: ['profile'] })
      toast.show('Name saved.')
    } catch {
      setSaveError("We couldn't save your name. Check your connection and try again.")
    } finally {
      setSaving(false)
    }
  }

  async function saveGoals() {
    if (!uid) return
    const ok = await form.trigger(['waterMl', 'steps', 'targetWeightKg'])
    if (!ok) return
    const { waterMl, steps, targetWeightKg } = form.getValues()
    setSaving(true)
    setSaveError(null)
    try {
      const targetChanged = goals.weight?.target !== targetWeightKg
      const start =
        targetChanged || !goals.weight ? (latestWeight ?? goals.weight?.start ?? targetWeightKg) : goals.weight.start

      const { error } = await supabase.from('goals').upsert(
        [
          { user_id: uid, metric: 'weight', target_value: targetWeightKg, start_value: start },
          { user_id: uid, metric: 'water', target_value: waterMl },
          { user_id: uid, metric: 'steps', target_value: steps },
        ],
        { onConflict: 'user_id,metric' },
      )
      if (error) throw error
      await Promise.all(['goals', 'latestWeight', 'history', 'day', 'calendar'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
      toast.show('Daily goals saved.')
    } catch {
      setSaveError("We couldn't save your goals. Check your connection and try again.")
    } finally {
      setSaving(false)
    }
  }

  async function saveTracking() {
    if (!uid) return
    const { tracksPeriods: tp, periodPredictions: pp } = form.getValues()
    setSaving(true)
    setSaveError(null)
    try {
      const { error } = await supabase.from('profiles').update({ tracks_periods: tp, period_predictions: pp }).eq('id', uid)
      if (error) throw error
      await Promise.all(['profile', 'day', 'calendar'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
      toast.show('Tracking settings saved.')
    } catch {
      setSaveError("We couldn't save tracking settings. Check your connection and try again.")
    } finally {
      setSaving(false)
    }
  }

  // --- Sub-views (a tap inside Settings) ---
  if (section) {
    return (
      <div className="space-y-4 pb-4">
        <BackHeader title={SECTION_TITLES[section]} onBack={closeSection} />

        {section === 'you' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void saveYou()
            }}
            noValidate
            className="space-y-4"
          >
            <section className="card">
              <label htmlFor="set-name" className="field-label">
                Name
              </label>
              <input
                id="set-name"
                type="text"
                autoComplete="given-name"
                maxLength={40}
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
                <p className="field-hint">Your partner sees this name, and your reminders use it.</p>
              )}
              <p className="mt-4 text-sm text-ink-soft">
                Signed in as <span className="font-semibold text-ink">{session?.user.email}</span>
              </p>
            </section>
            {saveError && (
              <p role="alert" className="field-error">
                {saveError}
              </p>
            )}
            <button type="submit" className="btn-primary w-full" disabled={saving}>
              {saving ? 'Saving' : 'Save name'}
            </button>
          </form>
        )}

        {section === 'goals' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void saveGoals()
            }}
            noValidate
            className="space-y-4"
          >
            <section className="card">
              <label htmlFor="set-water" className="field-label">
                Water per day (ml)
              </label>
              <input
                id="set-water"
                type="number"
                inputMode="numeric"
                step="50"
                placeholder={sugWater ? `NumPy suggests ${sugWater.toLocaleString('en-IN')} ml` : undefined}
                className="field-input"
                aria-invalid={errors.waterMl ? true : undefined}
                aria-describedby={errors.waterMl ? 'err-waterMl' : undefined}
                {...register('waterMl', { valueAsNumber: true })}
              />
              {errors.waterMl && (
                <p role="alert" className="field-error" id="err-waterMl">
                  {errors.waterMl.message}
                </p>
              )}

              <label htmlFor="set-steps" className="field-label mt-4">
                Steps per day
              </label>
              <input
                id="set-steps"
                type="number"
                inputMode="numeric"
                step="500"
                placeholder={`NumPy suggests ${sugSteps.toLocaleString('en-IN')} steps`}
                className="field-input"
                aria-invalid={errors.steps ? true : undefined}
                aria-describedby={errors.steps ? 'err-steps' : undefined}
                {...register('steps', { valueAsNumber: true })}
              />
              {errors.steps && (
                <p role="alert" className="field-error" id="err-steps">
                  {errors.steps.message}
                </p>
              )}

              <label htmlFor="set-target" className="field-label mt-4">
                Target weight (kg)
              </label>
              <input
                id="set-target"
                type="number"
                inputMode="decimal"
                step="any"
                placeholder={sugTarget && isPositive(sugTarget) ? `NumPy suggests ${sugTarget} kg` : undefined}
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
                <p className="field-hint">Changing your target restarts weight progress from your latest weight.</p>
              )}
            </section>
            {saveError && (
              <p role="alert" className="field-error">
                {saveError}
              </p>
            )}
            <button type="submit" className="btn-primary w-full" disabled={saving}>
              {saving ? 'Saving' : 'Save daily goals'}
            </button>
          </form>
        )}

        {section === 'reminders' && <ReminderSettings />}

        {section === 'tracking' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void saveTracking()
            }}
            noValidate
            className="space-y-4"
          >
            <section className="card">
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#D6204A]" {...register('tracksPeriods')} />
                <span>
                  <span className="block font-semibold">Track my periods</span>
                  <span className="mt-0.5 block text-sm text-ink-mute">Adds a period card to Today. Turning it off keeps your past entries.</span>
                </span>
              </label>
              {tracksPeriods && (
                <label className="mt-4 flex cursor-pointer items-start gap-3">
                  <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#D6204A]" {...register('periodPredictions')} />
                  <span>
                    <span className="block font-semibold">Predict my next period</span>
                    <span className="mt-0.5 block text-sm text-ink-mute">
                      An estimate from your own past cycles, worked out on your device. It needs 3 logged periods and is not medical advice or contraception.
                    </span>
                  </span>
                </label>
              )}
            </section>
            {saveError && (
              <p role="alert" className="field-error">
                {saveError}
              </p>
            )}
            <button type="submit" className="btn-primary w-full" disabled={saving}>
              {saving ? 'Saving' : 'Save tracking'}
            </button>
          </form>
        )}

        {section === 'sync' && <AppSyncSection />}

        {section === 'security' && <PasskeysSection />}

        {section === 'appearance' && <AppearanceSection />}

        {section === 'data' && <DataSection />}
      </div>
    )
  }

  // --- Main Settings Hub ---
  const goalsSummary =
    [
      goals.water != null ? `${goals.water.toLocaleString('en-IN')} ml` : null,
      goals.steps != null ? `${goals.steps.toLocaleString('en-IN')} steps` : null,
      goals.weight?.target != null ? `${goals.weight.target} kg` : null,
    ]
      .filter(Boolean)
      .join(' · ') || 'Set your daily targets'

  const reminderSummary = `${profile.tone === 'roast' ? 'Roast me' : 'Keep it gentle'} · Quiet ${hhmm(profile.quiet_start)}–${hhmm(profile.quiet_end)}`
  const trackingSummary = profile.tracks_periods
    ? profile.period_predictions
      ? 'Periods & predictions on'
      : 'Periods on'
    : 'Periods off'
  const syncSummary = syncInfo.data
    ? syncInfo.data.last_summary
      ? `Connected · ${syncInfo.data.last_summary}`
      : 'Connected · Ready to sync'
    : 'Samsung Health, Apex Wear & Apple Health'

  const iconProps = { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const }

  return (
    <div className="space-y-4 pb-4">
      <h1 className="text-3xl font-extrabold">Settings</h1>

      <section aria-label="Settings menu" className="card divide-y divide-ink/10 !p-0">
        <HubRow
          title="You"
          subtitle={`${profile.name}${session?.user.email ? ` · ${session.user.email}` : ''}`}
          onClick={() => openSection('you')}
          icon={
            <svg {...iconProps}>
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.5-6 8-6s8 2 8 6" />
            </svg>
          }
        />
        <HubRow
          title="Daily goals"
          subtitle={goalsSummary}
          onClick={() => openSection('goals')}
          icon={
            <svg {...iconProps}>
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="4" />
              <path d="M12 3v2M12 19v2M3 12h2M19 12h2" />
            </svg>
          }
        />
        <HubRow
          title="Reminders & style"
          subtitle={reminderSummary}
          onClick={() => openSection('reminders')}
          icon={
            <svg {...iconProps}>
              <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6" />
              <path d="M10 19a2 2 0 0 0 4 0" />
            </svg>
          }
        />
        <HubRow
          title="Tracking"
          subtitle={trackingSummary}
          onClick={() => openSection('tracking')}
          icon={
            <svg {...iconProps}>
              <path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10Z" />
            </svg>
          }
        />
        <HubRow
          title="App sync"
          subtitle={syncSummary}
          onClick={() => openSection('sync')}
          icon={
            <svg {...iconProps}>
              <path d="M21 12a9 9 0 0 0-15.5-6.3L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 15.5 6.3L21 16" />
              <path d="M16 16h5v5" />
            </svg>
          }
        />
        <HubRow
          title="Appearance"
          subtitle={THEME_LABELS[themePref]}
          onClick={() => openSection('appearance')}
          icon={
            <svg {...iconProps}>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          }
        />
        <HubRow
          title="Your data & account"
          subtitle="Download JSON/CSV · Delete account"
          onClick={() => openSection('data')}
          icon={
            <svg {...iconProps}>
              <ellipse cx="12" cy="6" rx="8" ry="3" />
              <path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6" />
              <path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
            </svg>
          }
        />
        <HubRow
          title="Passkeys & sign-in"
          subtitle="Face ID & Fingerprint quick login"
          onClick={() => openSection('security')}
          icon={
            <svg {...iconProps}>
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          }
        />
      </section>

      <section className="card space-y-2.5" aria-label="App actions">
        <button type="button" className="btn-quiet w-full" onClick={triggerAppTour}>
          Replay app tour
        </button>

        {confirmSignOut ? (
          <div role="alert" className="space-y-3 rounded-2xl bg-heart-soft p-4">
            <p className="text-sm font-semibold text-heart-dark">
              {pendingCount()} {pendingCount() === 1 ? 'change hasn' : 'changes haven'}'t synced yet. If you sign out now, {pendingCount() === 1 ? 'it' : 'they'} will be lost.
            </p>
            <div className="grid gap-2">
              <button type="button" className="btn-ink w-full" onClick={() => setConfirmSignOut(false)}>
                Stay signed in
              </button>
              <button type="button" className="btn-quiet w-full" onClick={() => void signOut()}>
                Sign out anyway
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn-quiet w-full" onClick={() => void trySignOut()}>
            Sign out
          </button>
        )}
      </section>

      <footer className="mt-2 border-t border-ink/10 pt-5 text-center text-xs text-ink-mute">
        <p className="font-medium text-ink-soft">NumPy · Health Tracking for Two</p>
        <p className="mt-1">© {new Date().getFullYear()} Kevin Makwana · NumPy. All rights reserved.</p>
      </footer>
    </div>
  )
}