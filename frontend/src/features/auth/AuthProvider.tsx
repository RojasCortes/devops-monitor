import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { isUnauthorized, setSessionExpiredHandler } from '../../lib/api'
import { clearToken, getToken, saveToken } from '../../lib/session'
import { getCurrentUser, login } from './authApi'
import { AuthContext, type AuthState } from './useAuth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() =>
    getToken() ? { status: 'loading' } : { status: 'signedOut', expired: false },
  )

  useEffect(() => {
    setSessionExpiredHandler(() => setState({ status: 'signedOut', expired: true }))
    return () => setSessionExpiredHandler(() => {})
  }, [])

  // Restore the session after a page reload.
  useEffect(() => {
    if (state.status !== 'loading') return
    const controller = new AbortController()
    getCurrentUser(controller.signal)
      .then((user) => setState({ status: 'signedIn', user }))
      .catch((error: unknown) => {
        // The expired-session handler already dealt with a 401.
        if (controller.signal.aborted || isUnauthorized(error)) return
        setState({ status: 'unreachable' })
      })
    return () => controller.abort()
  }, [state.status])

  const signIn = useCallback(async (email: string, password: string) => {
    const { accessToken, user } = await login(email, password)
    saveToken(accessToken)
    setState({ status: 'signedIn', user })
  }, [])

  const signOut = useCallback(() => {
    clearToken()
    setState({ status: 'signedOut', expired: false })
  }, [])

  const retry = useCallback(() => setState({ status: 'loading' }), [])

  const auth = useMemo(() => ({ state, signIn, signOut, retry }), [state, signIn, signOut, retry])
  return <AuthContext value={auth}>{children}</AuthContext>
}
