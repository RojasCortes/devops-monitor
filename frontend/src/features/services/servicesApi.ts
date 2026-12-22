import { api } from '../../lib/api'

export type ServiceInput = {
  name: string
  description: string
  url: string
  environment: string
  repository: string
  intervalSeconds: number
  timeoutSeconds: number
  failureThreshold: number
  expectedStatus: number | null
}

export type Service = Omit<ServiceInput, 'repository'> & {
  id: number
  repository: string | null
  enabled: boolean
  status: 'UNKNOWN' | 'UP' | 'DOWN'
  lastCheckAt: string | null
  lastResponseMs: number | null
}

export type Day = { day: string; checks: number; failures: number }
export type ServiceSummary = Service & { uptime: number | null; days: Day[] }
export type ServiceDetail = ServiceSummary & {
  uptimes: { day: number | null; week: number | null; month: number | null; quarter: number | null }
}
export type ResponseTime = { at: string; responseMs: number | null; checks: number; failures: number }
export type CheckError = 'TIMEOUT' | 'DNS' | 'CONNECTION' | 'TLS' | 'STATUS' | 'BLOCKED'
export type CheckResult = { ok: boolean; responseMs: number; statusCode: number | null; error: CheckError | null }

/** What a person needs to know: a paused service has no state, whatever it was before. */
export const stateOf = ({ enabled, status }: Pick<Service, 'enabled' | 'status'>) => (enabled ? status : 'PAUSED')

export async function getServices(signal: AbortSignal) {
  const { data } = await api.get<ServiceSummary[]>('/api/services', { signal })
  return data
}

export async function getService(id: string, signal: AbortSignal) {
  const { data } = await api.get<ServiceDetail>(`/api/services/${id}`, { signal })
  return data
}

export async function getResponseTimes(id: number, signal: AbortSignal) {
  const { data } = await api.get<ResponseTime[]>(`/api/services/${id}/response-times`, { signal })
  return data
}

export async function createService(input: ServiceInput) {
  const { data } = await api.post<Service>('/api/services', input)
  return data
}

export async function updateService(id: number, changes: Partial<ServiceInput & { enabled: boolean }>) {
  const { data } = await api.patch<Service>(`/api/services/${id}`, changes)
  return data
}

export async function deleteService(id: number) {
  await api.delete(`/api/services/${id}`)
}

export async function checkService(id: number) {
  const { data } = await api.post<CheckResult>(`/api/services/${id}/check`)
  return data
}
