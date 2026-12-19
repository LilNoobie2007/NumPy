import { supabase } from '@/lib/supabase'

export interface PasskeyItem {
  id: string
  friendly_name: string | null
  created_at: string
  last_used_at: string | null
}

type AuthErr = { message?: string } | null

interface WebAuthnApi {
  registerPasskey?: (opts?: { friendlyName?: string }) => Promise<{ data?: unknown; error: AuthErr }>
  signInWithPasskey?: () => Promise<{ data?: unknown; error: AuthErr }>
  listPasskeys?: () => Promise<{ data?: { passkeys?: PasskeyItem[] } | PasskeyItem[]; error: AuthErr }>
  deletePasskey?: (opts: { id: string }) => Promise<{ error: AuthErr }>
}

function getWebAuthn(): WebAuthnApi | null {
  const auth = supabase.auth as unknown as { webauthn?: WebAuthnApi } & WebAuthnApi
  if (auth.webauthn) return auth.webauthn
  if (auth.registerPasskey || auth.signInWithPasskey) return auth
  return null
}

/** True when this browser/PWA supports WebAuthn passkeys. */
export function isPasskeySupported(): boolean {
  if (typeof window === 'undefined') return false
  return typeof window.PublicKeyCredential !== 'undefined' && Boolean(navigator.credentials)
}

export function friendlyPasskeyError(err: unknown): string {
  const msg = (err instanceof Error ? err.message : typeof err === 'string' ? err : '').toLowerCase()
  if (msg.includes('abort') || msg.includes('cancel') || msg.includes('notallowed')) {
    return 'Passkey prompt was cancelled.'
  }
  if (msg.includes('not enabled') || msg.includes('disabled') || msg.includes('404')) {
    return 'Passkeys are not enabled yet in Supabase Auth settings.'
  }
  if (msg.includes('invalid') || msg.includes('not found') || msg.includes('no credentials')) {
    return 'No passkey found for this device. Sign in with email first, then add one in Settings.'
  }
  return "Passkey didn't work. Try again or sign in with your email code."
}

export async function listPasskeys(): Promise<PasskeyItem[]> {
  const api = getWebAuthn()
  if (!api?.listPasskeys) return []
  const { data, error } = await api.listPasskeys()
  if (error) throw new Error(error.message ?? 'list_failed')
  if (Array.isArray(data)) return data
  return data?.passkeys ?? []
}

export async function registerPasskey(friendlyName: string): Promise<void> {
  const api = getWebAuthn()
  if (!api?.registerPasskey) throw new Error('Passkeys are not supported in this client build.')
  const { error } = await api.registerPasskey({ friendlyName: friendlyName.trim() || 'This device' })
  if (error) throw new Error(error.message ?? 'register_failed')
}

export async function signInWithPasskey(): Promise<void> {
  const api = getWebAuthn()
  if (!api?.signInWithPasskey) throw new Error('Passkeys are not supported in this client build.')
  const { error } = await api.signInWithPasskey()
  if (error) throw new Error(error.message ?? 'signin_failed')
}

export async function deletePasskey(id: string): Promise<void> {
  const api = getWebAuthn()
  if (!api?.deletePasskey) throw new Error('Passkeys are not supported in this client build.')
  const { error } = await api.deletePasskey({ id })
  if (error) throw new Error(error.message ?? 'delete_failed')
}