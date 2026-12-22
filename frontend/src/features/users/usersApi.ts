import { api } from '../../lib/api'
import type { User } from '../auth/authApi'

export type Account = User & { active: boolean }

export async function getUsers(signal: AbortSignal) {
  const { data } = await api.get<Account[]>('/api/users', { signal })
  return data
}

export async function updateUser(id: number, changes: Partial<Pick<Account, 'role' | 'active'>>) {
  await api.patch(`/api/users/${id}`, changes)
}

export async function createUser(input: { name: string; email: string; password: string; role: User['role'] }) {
  await api.post('/api/users', input)
}
