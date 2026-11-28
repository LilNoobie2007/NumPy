import { useSyncExternalStore } from 'react'

export type ThemePref = 'system' | 'light' | 'dark'
const KEY = 'numpy-theme'
const BAR = { light: '#1C1A4A', dark: '#12112B' } // browser toolbar colour

const listeners = new Set<() => void>()
const media = typeof window !== 'undefined' && 'matchMedia' in window ? window.matchMedia('(prefers-color-scheme: dark)') : null

function read(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

let pref: ThemePref = typeof window === 'undefined' ? 'system' : read()

export const resolveTheme = (p: ThemePref, systemDark: boolean): 'light' | 'dark' => (p === 'system' ? (systemDark ? 'dark' : 'light') : p)

function apply() {
  if (typeof document === 'undefined') return
  const theme = resolveTheme(pref, Boolean(media?.matches))
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[theme])
  listeners.forEach((l) => l())
}

export function setTheme(next: ThemePref) {
  pref = next
  try {
    if (next === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, next)
  } catch {
    /* the choice still applies until the page closes */
  }
  apply()
}

media?.addEventListener('change', apply)
apply()

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
export const useThemePref = () => useSyncExternalStore(subscribe, () => pref, () => 'system' as ThemePref)
