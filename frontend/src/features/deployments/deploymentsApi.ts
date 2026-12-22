import type { RunStatus } from '../../components/RunTag'
import { api } from '../../lib/api'
import type { Page } from '../../lib/page'
import type { ServiceName } from '../incidents/incidentsApi'

export type Deployment = {
  id: number
  service: ServiceName
  version: string
  status: RunStatus
  author: string
  url: string | null
  startedAt: string
  finishedAt: string | null
}

export async function getDeployments(params: { serviceId?: number; page: number; size: number }, signal: AbortSignal) {
  const { data } = await api.get<Page<Deployment>>('/api/deployments', { params, signal })
  return data
}

export async function createDeployment(input: { serviceId: number; version: string; status: 'SUCCEEDED' | 'FAILED' }) {
  await api.post('/api/deployments', input)
}
