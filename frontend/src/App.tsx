import { lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './features/auth/AuthProvider'
import { LoginPage } from './features/auth/LoginPage'
import { RequireAdmin } from './features/auth/RequireAdmin'
import { RequireAuth } from './features/auth/RequireAuth'
import { I18nProvider } from './i18n/I18nProvider'
import { AppLayout } from './layout/AppLayout'
import { UiProviders } from './theme/UiProviders'

// Each page downloads when it is first opened.
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const ServicesPage = lazy(() => import('./features/services/ServicesPage').then((m) => ({ default: m.ServicesPage })))
const ServicePage = lazy(() => import('./features/services/ServicePage').then((m) => ({ default: m.ServicePage })))
const IncidentsPage = lazy(() => import('./features/incidents/IncidentsPage').then((m) => ({ default: m.IncidentsPage })))
const DeploymentsPage = lazy(() => import('./features/deployments/DeploymentsPage').then((m) => ({ default: m.DeploymentsPage })))
const PipelinesPage = lazy(() => import('./features/pipelines/PipelinesPage').then((m) => ({ default: m.PipelinesPage })))
const AlertsPage = lazy(() => import('./features/alerts/AlertsPage').then((m) => ({ default: m.AlertsPage })))
const UsersPage = lazy(() => import('./features/users/UsersPage').then((m) => ({ default: m.UsersPage })))

export default function App() {
  return (
    <BrowserRouter>
      <I18nProvider>
        <UiProviders>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<RequireAuth />}>
                <Route element={<AppLayout />}>
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/services" element={<ServicesPage />} />
                  <Route path="/services/:id" element={<ServicePage />} />
                  <Route path="/incidents" element={<IncidentsPage />} />
                  <Route path="/deployments" element={<DeploymentsPage />} />
                  <Route path="/pipelines" element={<PipelinesPage />} />
                  <Route path="/alerts" element={<AlertsPage />} />
                  <Route element={<RequireAdmin />}>
                    <Route path="/users" element={<UsersPage />} />
                  </Route>
                  <Route path="*" element={<Navigate to="/dashboard" replace />} />
                </Route>
              </Route>
            </Routes>
          </AuthProvider>
        </UiProviders>
      </I18nProvider>
    </BrowserRouter>
  )
}
