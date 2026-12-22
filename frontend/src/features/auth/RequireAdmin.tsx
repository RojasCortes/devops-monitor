import { Navigate, Outlet } from 'react-router-dom'
import { useIsAdmin } from './useAuth'

/** Hides pages the API would refuse anyway. */
export function RequireAdmin() {
  return useIsAdmin() ? <Outlet /> : <Navigate to="/dashboard" replace />
}
