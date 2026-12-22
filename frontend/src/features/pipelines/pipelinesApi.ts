import type { RunStatus } from '../../components/RunTag'
import { api } from '../../lib/api'
import type { Page } from '../../lib/page'

export type Stage = { name: string; status: RunStatus; startedAt: string | null; finishedAt: string | null }
export type Pipeline = {
  id: number
  repository: string
  name: string
  branch: string
  commit: string
  title: string
  author: string
  url: string | null
  status: RunStatus
  startedAt: string
  finishedAt: string | null
  stages: Stage[]
}

export async function getPipelines(
  params: { repository?: string; status?: string; page: number; size: number },
  signal: AbortSignal,
) {
  const { data } = await api.get<Page<Pipeline>>('/api/pipelines', { params, signal })
  return data
}
