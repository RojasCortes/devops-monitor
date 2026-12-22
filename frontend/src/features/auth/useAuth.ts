import { createContext, useContext } from 'react'
import type { User } from './authApi'

export type AuthState =
  | { status: 'loading' }
  | { status: 'unreachable' }
  | { status: 'signedOut'; expired: boolean }
  | { status: 'signedIn'; user: User }

type Auth = {
  state: AuthState
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => void
  retry: () => void
}

export const AuthContext = createContext<Auth | null>(null)

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside AuthProvider')
  return auth
}

/** The person signed in. Only for pages behind RequireAuth. */
export function useCurrentUser() {
  const { state } = useAuth()
  if (state.status !== 'signedIn') throw new Error('Nobody is signed in')
  return state.user
}

export function useIsAdmin() {
  const { state } = useAuth()
  return state.status === 'signedIn' && state.user.role === 'ADMIN'
}
