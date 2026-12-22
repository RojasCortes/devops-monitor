import { api } from '../../lib/api'
import type { Deployment } from '../deployments/deploymentsApi'
import type { Incident } from '../incidents/incidentsApi'
import type { Day } from '../services/servicesApi'

export type Dashboard = {
  up: number
  down: number
  other: number
  uptime: number | null
  responseMs: number | null
  hours: { at: string; responseMs: number | null }[]
  days: Day[]
  openIncidents: Incident[]
  recentIncidents: Incident[]
  recentDeployments: Deployment[]
}

export async function getDashboard(signal: AbortSignal) {
  const { data } = await api.get<Dashboard>('/api/dashboard', { signal })
  return data
}
