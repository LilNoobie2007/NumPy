import { createClient } from '@supabase/supabase-js'
import { offlineFetch } from '@/lib/offline/fetch'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !anonKey) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env.local and fill both in.',
  )
}

// The anon key is public by design. What protects the data is Row Level
// Security in supabase/migrations. Never ship the service_role key here.
export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  // log writes made without a connection wait on this device and sync later (lib/offline)
  global: { fetch: offlineFetch },
})
