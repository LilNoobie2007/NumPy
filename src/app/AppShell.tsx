import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast'
import { useQueryClient } from '@tanstack/react-query'
import { OfflineBanner } from '@/components/OfflineBanner'
import { flush, setAfterSync } from '@/lib/offline/sync'
import { pendingCount } from '@/lib/offline/store'
import { syncSubscription } from '@/lib/push'
import { useNotificationRealtime } from '@/features/notifications/api'
import { AppTour } from '@/components/AppTour'

const icon = { viewBox: '0 0 32 32', width: 26, height: 26, fill: 'none', stroke: 'currentColor', strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

const TABS: { to: string; label: string; end?: boolean; icon: ReactNode }[] = [
  {
    to: '/app',
    label: 'Today',
    end: true,
    icon: (
      <svg {...icon}>
        <path d="M16 28 C16 28 2 19 2 10.5 C2 6 5.5 3 9.5 3 C12.5 3 14.8 4.6 16 7 C17.2 4.6 19.5 3 22.5 3 C26.5 3 30 6 30 10.5 C30 19 16 28 16 28 Z" />
      </svg>
    ),
  },
  {
    to: '/app/calendar',
    label: 'Calendar',
    icon: (
      <svg {...icon}>
        <rect x="4" y="6" width="24" height="21" rx="4" />
        <path d="M4 13h24M10 3v6M22 3v6" />
      </svg>
    ),
  },
  {
    to: '/app/partner',
    label: 'Partner',
    icon: (
      <svg {...icon}>
        <circle cx="11" cy="10" r="4.5" />
        <circle cx="23" cy="12" r="3.5" />
        <path d="M3 27c0-5 3.5-8 8-8s8 3 8 8M21 20.5c4.5 0 8 2.5 8 6.5" />
      </svg>
    ),
  },
  {
    to: '/app/trends',
    label: 'Trends',
    icon: (
      <svg {...icon}>
        <path d="M5 27V15M13 27V6M21 27V19M28 27V11" />
      </svg>
    ),
  },
  {
    to: '/app/settings',
    label: 'Settings',
    icon: (
      <svg {...icon}>
        <path d="M4 9h24M4 23h24" />
        <circle cx="11" cy="9" r="3.5" className="fill-surface" />
        <circle cx="21" cy="23" r="3.5" className="fill-surface" />
      </svg>
    ),
  },
]

/** Things that run quietly while the app is open. Lives inside ToastProvider so it can show toasts. */
function Background() {
  const qc = useQueryClient()
  useNotificationRealtime()

  useEffect(() => {
    void syncSubscription()
  }, [])

  // Send changes made offline: when the app opens, when the connection returns, when the app comes
  // back to the front, and every 30 seconds while something is still waiting.
  useEffect(() => {
    setAfterSync(() => void qc.invalidateQueries())
    const go = () => void flush()
    const onVisible = () => document.visibilityState === 'visible' && go()
    go()
    window.addEventListener('online', go)
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(() => pendingCount() > 0 && go(), 30_000)
    return () => {
      window.removeEventListener('online', go)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [qc])

  return null
}

const TITLES: Record<string, string> = {
  '/app': 'Today',
  '/app/calendar': 'Calendar',
  '/app/partner': 'Partner',
  '/app/trends': 'Trends',
  '/app/notifications': 'Notifications',
  '/app/settings': 'Settings',
}

/**
 * On every screen change: set the page title and move keyboard and screen reader focus to the
 * top of the new screen. Without this, a screen reader stays on the tab you pressed and says nothing.
 */
function useRouteAnnouncement(main: RefObject<HTMLElement | null>) {
  const { pathname } = useLocation()
  const first = useRef(true)
  useEffect(() => {
    document.title = `${TITLES[pathname] ?? 'NumPy'} · NumPy`
    if (first.current) {
      first.current = false
      return
    }
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [pathname, main])
}

export default function AppShell() {
  const main = useRef<HTMLElement>(null)
  useRouteAnnouncement(main)
  return (
    <ToastProvider>
      <Background />
      <a href="#main" className="btn-ink sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100]">
        Skip to content
      </a>
      <main id="main" ref={main} tabIndex={-1} className="mx-auto min-h-[100dvh] w-full max-w-xl px-4 pb-28 pt-3 outline-none sm:px-6">
        <OfflineBanner />
        <Outlet />
      </main>

      <AppTour/>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/10 bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {TABS.map((t) => (
            <li key={t.to}>
              <NavLink
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  `flex min-h-[64px] flex-col items-center justify-center gap-1 text-xs font-semibold transition ${
                    isActive ? 'text-heart-dark' : 'text-ink-mute hover:text-ink'
                  }`
                }
              >
                {t.icon}
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </ToastProvider>
  )
}
