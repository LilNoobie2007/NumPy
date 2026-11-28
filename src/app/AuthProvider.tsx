import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { clearOfflineData } from '@/lib/offline/store'
import { supabase } from '@/lib/supabase'

/**
 * The saved login, read straight from storage. Used only when the phone is offline and the login
 * token has expired: the app can't refresh it without a connection, but you can still look at and
 * log your day. Nothing is sent to the server with it; changes wait on the device until the real
 * session is refreshed.
 */
function savedSession(): Session | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !/^sb-.+-auth-token$/.test(key)) continue
      const parsed = JSON.parse(localStorage.getItem(key) ?? 'null') as Session | null
      if (parsed?.user?.id && parsed.refresh_token) return parsed
    }
  } catch {
    /* no saved login */
  }
  return null
}

interface AuthState {
  session: Session | null
  /** true until we know whether there is a saved session */
  loading: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const queryClient = useQueryClient()

  useEffect(() => {
    let active = true

    const load = () =>
      supabase.auth.getSession().then(({ data }) => {
        if (!active) return
        // offline with an expired token: fall back to the saved login so the app still opens
        setSession(data.session ?? (navigator.onLine ? null : savedSession()))
        setLoading(false)
      })
    void load()

    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // a failed refresh while offline isn't a sign-out
      if (!next && event !== 'SIGNED_OUT' && !navigator.onLine) return
      setSession(next)
      setLoading(false)
      // never leave one person's cached data around for the next sign-in
      if (event === 'SIGNED_OUT') {
        queryClient.clear()
        void clearOfflineData()
      }
    })

    // back online: swap the saved login for a freshly refreshed one
    const onOnline = () => void load()
    window.addEventListener('online', onOnline)

    return () => {
      active = false
      data.subscription.unsubscribe()
      window.removeEventListener('online', onOnline)
    }
  }, [queryClient])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  const value = useMemo(() => ({ session, loading, signOut }), [session, loading, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
