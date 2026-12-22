import { api } from '../../lib/api'
import type { Page } from '../../lib/page'
import type { CheckError } from '../services/servicesApi'

export type ServiceName = { id: number; name: string; environment: string }
export type Incident = {
  id: number
  service: ServiceName
  startedAt: string
  resolvedAt: string | null
  error: CheckError
  statusCode: number | null
  note: string
  deploymentBefore: { version: string; at: string } | null
}

export async function getIncidents(
  params: { state?: string; serviceId?: number; page: number; size: number },
  signal: AbortSignal,
) {
  const { data } = await api.get<Page<Incident>>('/api/incidents', { params, signal })
  return data
}

export async function saveNote(id: number, note: string) {
  await api.patch(`/api/incidents/${id}`, { note })
}
