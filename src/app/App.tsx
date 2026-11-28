import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { useAuth } from '@/app/AuthProvider'
import { useProfile } from '@/app/useProfile'
import { Splash } from '@/components/Splash'
import Landing from '@/features/landing/Landing'
import Login from '@/features/auth/Login'
import Onboarding from '@/features/onboarding/Onboarding'
import AppShell from '@/app/AppShell'
import Today from '@/features/home/Today'
import Trends from '@/features/trends/Trends'
import Settings from '@/features/settings/Settings'
import Partner from '@/features/partner/Partner'
import Calendar from '@/features/calendar/Calendar'
import Notifications from '@/features/notifications/Notifications'

/** Signed-out visitors go to /login. */
function RequireAuth() {
  const { session, loading } = useAuth()
  if (loading) return <Splash />
  if (!session) return <Navigate to="/login" replace />
  return <Outlet />
}

/** Signed-in people who haven't finished setup go to /onboarding. */
function RequireProfile() {
  const { data: profile, isLoading, isError, refetch } = useProfile()
  if (isLoading) return <Splash />
  if (isError) {
    return (
      <div className="grid min-h-[100dvh] place-items-center px-6 text-center">
        <div className="max-w-sm">
          <h1 className="text-2xl font-bold">Couldn't load your profile</h1>
          <p className="mt-2 text-ink-mute">Check your connection, then try again.</p>
          <button type="button" className="btn-ink mt-5" onClick={() => void refetch()}>
            Try again
          </button>
        </div>
      </div>
    )
  }
  if (!profile?.onboarding_done) return <Navigate to="/onboarding" replace />
  return <Outlet />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />

      <Route element={<RequireAuth />}>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route element={<RequireProfile />}>
          <Route element={<AppShell />}>
            <Route path="/app" element={<Today />} />
            <Route path="/app/calendar" element={<Calendar />} />
            <Route path="/app/partner" element={<Partner />} />
            <Route path="/app/trends" element={<Trends />} />
            <Route path="/app/notifications" element={<Notifications />} />
            <Route path="/app/settings" element={<Settings />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
