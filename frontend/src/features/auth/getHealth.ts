import axios from 'axios'

export type Health = {
  status: string
  components?: { db?: { status: string } }
}

export async function getHealth(signal?: AbortSignal): Promise<Health> {
  // Sent without the session token: checking it needs the database, which may be the part that is down.
  const { data } = await axios.get<Health>('/api/health', {
    signal,
    timeout: 180_000,
    // The API answers 503 with the same body when a component is down.
    validateStatus: (status) => status === 200 || status === 503,
  })
  // A dev proxy or gateway can also answer 503, without a health body.
  if (typeof data?.status !== 'string') throw new Error('Unexpected health response')
  return data
}
