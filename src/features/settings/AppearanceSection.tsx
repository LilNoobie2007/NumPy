import { setTheme, useThemePref, type ThemePref } from '@/lib/theme'

const OPTIONS: { value: ThemePref; label: string }[] = [
  { value: 'system', label: 'Match my device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

/** Light, dark, or follow the phone. Saved on this device only. */
export function AppearanceSection() {
  const pref = useThemePref()
  return (
    <section className="card" aria-labelledby="set-look">
      <h2 id="set-look" className="text-xl font-bold">
        Appearance
      </h2>
      <div role="radiogroup" aria-labelledby="set-look" className="mt-3 flex flex-wrap gap-2">
        {OPTIONS.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={pref === o.value} aria-pressed={undefined} className={`chip ${pref === o.value ? '!border-ink !bg-ink !text-chalk' : ''}`} onClick={() => setTheme(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
      <p className="field-hint">This setting stays on this device.</p>
    </section>
  )
}
