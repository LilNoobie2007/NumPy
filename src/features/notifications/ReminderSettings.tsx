import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useProfile } from '@/app/useProfile'
import { Switch } from '@/components/Switch'
import { useToast } from '@/components/Toast'
import { MAX_REMINDER_TIME, MIN_REMINDER_TIME, REMINDERS, hhmm, inQuietHours } from '@/lib/notifications'
import { currentSubscription, disablePush, enablePush, pushSupport, sendTestPush } from '@/lib/push'
import { supabase } from '@/lib/supabase'
import type { Profile } from '@/lib/types'
type Tone = Profile['tone']
import { useUserId } from '@/features/tracking/api'
import { usePrefs, useSavePref, useSubscriptionCount } from './api'

/** Reminders & style: pick Hinglish tone, turn push on for this device, and set reminder times. */
export function ReminderSettings() {
  const uid = useUserId()
  const qc = useQueryClient()
  const toast = useToast()
  const { data: profile } = useProfile()
  const prefs = usePrefs()
  const savePref = useSavePref()
  const subs = useSubscriptionCount()

  const support = pushSupport()
  const [thisDevice, setThisDevice] = useState<boolean | null>(null)
  const [permission, setPermission] = useState<NotificationPermission>(() => ('Notification' in window ? Notification.permission : 'default'))
  const [busy, setBusy] = useState(false)
  const [toneSaving, setToneSaving] = useState(false)

  useEffect(() => {
    void currentSubscription().then((s) => setThisDevice(Boolean(s)))
  }, [])

  if (!profile) return null
  const quietStart = hhmm(profile.quiet_start)
  const quietEnd = hhmm(profile.quiet_end)
  const on = thisDevice === true && permission === 'granted'

  async function saveTone(nextTone: Tone) {
    if (nextTone === profile?.tone || toneSaving) return
    setToneSaving(true)
    const { error } = await supabase.from('profiles').update({ tone: nextTone }).eq('id', uid)
    setToneSaving(false)
    if (error) {
      toast.show("Couldn't save reminder style. Try again.", 'error')
      return
    }
    await qc.invalidateQueries({ queryKey: ['profile'] })
    toast.show(nextTone === 'roast' ? 'Switched to Roast me.' : 'Switched to Keep it gentle.')
  }

  async function turnOn() {
    setBusy(true)
    const r = await enablePush()
    setPermission('Notification' in window ? Notification.permission : 'default')
    setThisDevice(r === 'enabled')
    await qc.invalidateQueries({ queryKey: ['pushSubs', uid] })
    setBusy(false)
    if (r === 'enabled') toast.show('Reminders are on for this device.')
    else if (r === 'failed') toast.show("Couldn't turn reminders on. Check your connection and try again.", 'error')
  }

  async function turnOff() {
    setBusy(true)
    try {
      await disablePush()
      setThisDevice(false)
      await qc.invalidateQueries({ queryKey: ['pushSubs', uid] })
      toast.show('Reminders are off for this device.')
    } catch {
      toast.show("Couldn't turn reminders off. Try again.", 'error')
    } finally {
      setBusy(false)
    }
  }

  async function test() {
    setBusy(true)
    const r = await sendTestPush()
    setBusy(false)
    if (r === 'sent') toast.show('Test sent. It should arrive in a few seconds.')
    else if (r === 'too_soon') toast.show('Wait a minute before sending another test.', 'error')
    else toast.show("The test didn't go through. Check that the reminder service is set up.", 'error')
  }

  async function saveQuiet(field: 'quiet_start' | 'quiet_end', value: string) {
    if (!value) return
    const next = { quiet_start: quietStart, quiet_end: quietEnd, [field]: value }
    if (next.quiet_start === next.quiet_end) {
      toast.show('Quiet hours need different start and end times.', 'error')
      return
    }
    const { error } = await supabase.from('profiles').update({ [field]: value }).eq('id', uid)
    if (error) toast.show("Couldn't save quiet hours.", 'error')
    else await qc.invalidateQueries({ queryKey: ['profile'] })
  }

  return (
    <div className="space-y-4">
      <section className="card" aria-labelledby="set-style">
        <h2 id="set-style" className="text-xl font-bold">
          Reminder style
        </h2>
        <fieldset className="mt-3 space-y-3" disabled={toneSaving}>
          <legend className="sr-only">Reminder style</legend>
          {(
            [
              { value: 'roast', title: 'Roast me', example: `Oye ${profile.name}, hawa aur chai pe zinda rehne ka plan hai kya? Khaana log karo 👀` },
              { value: 'gentle', title: 'Keep it gentle', example: `Khaana khaaya ${profile.name}? Ek proper break lo, aaram se khaao aur log kar dena.` },
            ] as const
          ).map((opt) => (
            <label key={opt.value} className="block cursor-pointer">
              <input
                type="radio"
                name="reminder-tone"
                value={opt.value}
                checked={profile.tone === opt.value}
                onChange={() => void saveTone(opt.value)}
                className="peer sr-only"
              />
              <span className="block rounded-2xl border-2 border-ink/15 bg-surface p-4 transition peer-checked:border-ink peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-violet">
                <span className="block font-semibold">{opt.title}</span>
                <span className="mt-1 block text-sm text-ink-mute">{opt.example}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {profile.tone === 'roast' && <p className="field-hint">Playful teasing about habits, never about your body.</p>}
      </section>

      <section className="card" aria-labelledby="set-notify">
        <h2 id="set-notify" className="text-xl font-bold">
          Device &amp; schedule
        </h2>

        {support === 'needs-install' && (
          <p className="mt-2 text-sm text-ink-soft">On iPhone, reminders work after you add NumPy to your Home Screen: tap Share, then Add to Home Screen. Open it from there and come back here.</p>
        )}
        {support === 'unsupported' && <p className="mt-2 text-sm text-ink-soft">This browser can't show reminders. Try Chrome on Android or the installed app.</p>}
        {support === 'not-configured' && <p className="mt-2 text-sm text-ink-soft">Reminders aren't set up in this build yet. Add the push key described in the README.</p>}

        {support === 'ready' && (
          <div className="mt-3">
            {permission === 'denied' ? (
              <p className="text-sm text-ink-soft">Notifications are blocked for NumPy in this browser. Allow them in your browser's site settings, then come back.</p>
            ) : on ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-quiet" onClick={() => void test()} disabled={busy}>
                  Send a test
                </button>
                <button type="button" className="btn-quiet" onClick={() => void turnOff()} disabled={busy}>
                  Turn off on this device
                </button>
              </div>
            ) : (
              <>
                <p className="text-sm text-ink-soft">Get a nudge at the times you choose. You can turn it off any time.</p>
                <button type="button" className="btn-primary mt-3 w-full" onClick={() => void turnOn()} disabled={busy || thisDevice === null}>
                  {busy ? 'Turning on' : 'Turn on reminders'}
                </button>
              </>
            )}
            {subs.data !== undefined && subs.data > 0 && !on && permission !== 'denied' && (
              <p className="field-hint">Reminders are on for another device of yours.</p>
            )}
          </div>
        )}

        <ul className="mt-4 divide-y divide-ink/10">
          {REMINDERS.filter((r) => !r.needsPeriods || profile.tracks_periods).map((r) => {
            const p = prefs.data?.[r.category]
            const enabled = p?.enabled ?? true
            const time = p?.time ?? r.defaultTime
            const clash = inQuietHours(time, quietStart, quietEnd)
            return (
              <li key={r.category} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{r.label}</p>
                    <p className="text-sm text-ink-mute">{r.hint}</p>
                  </div>
                  <Switch label={`${r.label} reminder`} checked={enabled} disabled={!prefs.data || savePref.isPending} onChange={(v) => savePref.mutate({ category: r.category, enabled: v, time: p?.time ?? null })} />
                </div>
                {enabled && (
                  <div className="mt-2">
                    <label htmlFor={`t-${r.category}`} className="field-label">
                      {r.label} reminder time
                    </label>
                    <input
                      id={`t-${r.category}`}
                      type="time"
                      className="field-input max-w-[10rem]"
                      min={MIN_REMINDER_TIME}
                      max={MAX_REMINDER_TIME}
                      defaultValue={time}
                      key={time}
                      aria-invalid={clash ? true : undefined}
                      onBlur={(e) => {
                        const v = e.target.value
                        if (v && v !== time && v >= MIN_REMINDER_TIME && v <= MAX_REMINDER_TIME) savePref.mutate({ category: r.category, enabled: true, time: v })
                      }}
                    />
                    {clash && (
                      <p role="alert" className="field-error">
                        That's inside your quiet hours, so it won't be sent.
                      </p>
                    )}
                  </div>
                )}
              </li>
            )
          })}
          <li className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="font-semibold">Goal cheers</p>
              <p className="text-sm text-ink-mute">A message when you finish a goal</p>
            </div>
            <Switch label="Goal cheers" checked={prefs.data?.goals?.enabled ?? true} disabled={!prefs.data || savePref.isPending} onChange={(v) => savePref.mutate({ category: 'goals', enabled: v, time: null })} />
          </li>
          <li className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="font-semibold">Partner goal alerts</p>
              <p className="text-sm text-ink-mute">When your partner finishes a goal they share</p>
            </div>
            <Switch label="Partner goal alerts" checked={prefs.data?.partner?.enabled ?? true} disabled={!prefs.data || savePref.isPending} onChange={(v) => savePref.mutate({ category: 'partner', enabled: v, time: null })} />
          </li>
        </ul>

        <fieldset className="mt-2">
          <legend className="font-semibold">Quiet hours</legend>
          <p className="text-sm text-ink-mute">No reminders in this window.</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <div>
              <label htmlFor="q-start" className="field-label">
                From
              </label>
              <input id="q-start" type="time" className="field-input w-32" defaultValue={quietStart} key={`s${quietStart}`} onBlur={(e) => void (e.target.value !== quietStart && saveQuiet('quiet_start', e.target.value))} />
            </div>
            <div>
              <label htmlFor="q-end" className="field-label">
                Until
              </label>
              <input id="q-end" type="time" className="field-input w-32" defaultValue={quietEnd} key={`e${quietEnd}`} onBlur={(e) => void (e.target.value !== quietEnd && saveQuiet('quiet_end', e.target.value))} />
            </div>
          </div>
        </fieldset>
      </section>
    </div>
  )
}