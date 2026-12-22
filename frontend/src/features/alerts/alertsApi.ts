import { api } from '../../lib/api'
import type { Page } from '../../lib/page'

export const channelTypes = ['SLACK', 'DISCORD', 'WEBHOOK'] as const
export type ChannelType = (typeof channelTypes)[number]
export type Channel = { id: number; name: string; type: ChannelType; url: string; enabled: boolean }
export type Notification = {
  id: number
  channel: string
  event: 'DOWN' | 'RECOVERED' | 'TEST'
  status: 'PENDING' | 'SENT' | 'FAILED'
  attempts: number
  error: string | null
  createdAt: string
  service: { id: number; name: string } | null
}

export async function getChannels(signal: AbortSignal) {
  const { data } = await api.get<Channel[]>('/api/channels', { signal })
  return data
}

export async function createChannel(input: { name: string; type: ChannelType; url: string }) {
  await api.post('/api/channels', input)
}

export async function setChannelEnabled(id: number, enabled: boolean) {
  await api.patch(`/api/channels/${id}`, { enabled })
}

export async function deleteChannel(id: number) {
  await api.delete(`/api/channels/${id}`)
}

export async function testChannel(id: number) {
  const { data } = await api.post<Notification>(`/api/channels/${id}/test`)
  return data
}

export async function getNotifications(params: { page: number; size: number }, signal: AbortSignal) {
  const { data } = await api.get<Page<Notification>>('/api/notifications', { params, signal })
  return data
}
