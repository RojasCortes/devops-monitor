import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { expect, test, vi } from 'vitest'
import App from './App'
import type { User } from './features/auth/authApi'
import type { ServiceDetail } from './features/services/servicesApi'
import { api } from './lib/api'
import { saveLanguage, type Language } from './lib/language'
import { saveToken } from './lib/session'
import { LIVE_MS } from './lib/useLoad'

type Reply = { status?: number; body: unknown }

/** Opens the app at `path` against a fake API and returns the requests it receives. */
function open(path: string, replies: Record<string, Reply>, role?: User['role'], language: Language = 'en') {
  const requests: InternalAxiosRequestConfig[] = []
  saveLanguage(language)
  if (role) {
    saveToken('test-token')
    replies['GET /api/auth/me'] = { body: { id: 1, name: 'Ana', email: 'ana@example.com', role } }
  }
  api.defaults.adapter = async (config) => {
    requests.push(config)
    const { status = 200, body } = replies[`${config.method?.toUpperCase()} ${config.url}`] ?? { status: 404, body: {} }
    const response = { data: body, status, statusText: '', headers: {}, config }
    if (status >= 400) throw new AxiosError('Refused', undefined, config, undefined, response)
    return response
  }
  window.history.pushState(null, '', path)
  render(<App />)
  return requests
}

const service: ServiceDetail = {
  id: 5,
  name: 'Shop',
  description: '',
  url: 'https://shop.example.com',
  environment: 'Production',
  repository: null,
  intervalSeconds: 60,
  timeoutSeconds: 10,
  failureThreshold: 2,
  expectedStatus: null,
  enabled: true,
  status: 'DOWN',
  lastCheckAt: '2026-01-05T10:00:00Z',
  lastResponseMs: null,
  uptime: 0.5,
  days: [{ day: '2026-01-05', checks: 2, failures: 1 }],
  uptimes: { day: 0.5, week: 0.5, month: 0.5, quarter: null },
}
const page = (items: unknown[]) => ({ items, page: 0, size: 10, totalItems: items.length, totalPages: 1 })
const servicePage: Record<string, Reply> = {
  'GET /api/services/5': { body: service },
  'GET /api/services/5/response-times': { body: [] },
  'GET /api/deployments': { body: page([]) },
  'GET /api/incidents': {
    body: page([
      {
        id: 1, service: { id: 5, name: 'Shop', environment: 'Production' }, startedAt: '2026-01-05T10:00:00Z', resolvedAt: null,
        error: 'STATUS', statusCode: 503, note: '', deploymentBefore: { version: 'v1.4.2', at: '2026-01-05T09:56:00Z' },
      },
    ]),
  },
}

test('a wrong password and a blocked account show different messages', async () => {
  const replies: Record<string, Reply> = { 'POST /api/auth/login': { status: 401, body: {} } }
  open('/login', replies)
  await userEvent.type(await screen.findByLabelText('Email'), 'ana@example.com')
  await userEvent.type(screen.getByLabelText('Password'), 'wrong')
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByText(/incorrect email or password/i)).toBeTruthy()

  replies['POST /api/auth/login'] = { status: 429, body: {} }
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByText(/too many attempts/i)).toBeTruthy()
})

test('sends visitors without a session to the sign-in page', async () => {
  open('/services', {})
  await screen.findByLabelText('Email')
  expect(window.location.pathname).toBe('/login')
})

test('viewers cannot open the users page', async () => {
  open('/users', {}, 'VIEWER')
  await screen.findByRole('heading', { name: 'Dashboard' })
  expect(window.location.pathname).toBe('/dashboard')
  expect(screen.queryByRole('link', { name: 'Users' })).toBeNull()
})

test('speaks the language of the person, also to the API', async () => {
  const requests = open('/services', { 'GET /api/services': { body: [] } }, 'VIEWER', 'es')
  await screen.findByText('Todavía no hay servicios')
  expect(requests.at(-1)?.headers['Accept-Language']).toBe('es')
})

test('a service shows its incidents and the deployment that came before', async () => {
  open('/services/5', servicePage, 'ADMIN')
  await screen.findByText('It answered with status 503')
  expect(screen.getByText('4 min after deploying v1.4.2')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Check now' })).toBeTruthy()
})

test('viewers have no buttons to change anything', async () => {
  open('/services/5', servicePage, 'VIEWER')
  await screen.findByText('It answered with status 503')
  for (const name of ['Check now', 'Pause', 'Edit', 'Delete', 'Write a note']) {
    expect(screen.queryByRole('button', { name })).toBeNull()
  }
})

test('a new service sends numbers, and shows the errors of each field', async () => {
  const replies: Record<string, Reply> = {
    'GET /api/services': { body: [] },
    'POST /api/services': { status: 400, body: { errors: { url: 'Not a valid address' } } },
  }
  const requests = open('/services', replies, 'ADMIN')
  await userEvent.click((await screen.findAllByRole('button', { name: 'New service' }))[0])
  const dialog = await screen.findByRole('dialog')
  await userEvent.type(within(dialog).getByLabelText('Name'), 'Shop')
  await userEvent.type(within(dialog).getByLabelText('Address'), 'shop')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
  expect(await within(dialog).findByText('Not a valid address')).toBeTruthy()
  expect(JSON.parse(requests.find(({ method }) => method === 'post')?.data)).toMatchObject({
    name: 'Shop', url: 'shop', environment: 'Production', intervalSeconds: 60, expectedStatus: null,
  })
})

test('a failed refresh keeps the last data and says so', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const replies: Record<string, Reply> = { 'GET /api/services': { body: [service] } }
  open('/services', replies, 'VIEWER')
  await screen.findByText('Shop')
  replies['GET /api/services'] = { status: 500, body: {} }
  await vi.advanceTimersByTimeAsync(LIVE_MS)
  expect(await screen.findByText(/could not refresh/i)).toBeTruthy()
  expect(screen.getByText('Shop')).toBeTruthy()
  vi.useRealTimers()
})
