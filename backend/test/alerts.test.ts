import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from '@jest/globals'
import { AlertsService, type FullNotification } from '../src/alerts/alerts.service.js'
import { compose, duration } from '../src/alerts/messages.js'
import { TestApi } from './client.js'
import { inbox, stopTargets, switchable } from './targets.js'

let api: TestApi
let admin: ReturnType<TestApi['as']>
beforeAll(async () => { api = await TestApi.start() })
beforeEach(async () => {
  await api.clear()
  admin = api.as(await api.person('Root', 'ADMIN'))
})
afterEach(stopTargets)
afterAll(() => api.stop())

const sendDue = async () => {
  const alerts = api.app.get(AlertsService)
  for (const id of await alerts.claimDue(20)) await alerts.send(id)
}
const channel = (url: string, name = 'Hook') => admin.post('/channels', { name, type: 'WEBHOOK', url }).expect(201)

test('announces the failure and the recovery once', async () => {
  const { url, received } = await inbox()
  await channel(url)
  const server = await switchable(503)
  const { id } = await api.service(server.url)
  await api.check(id)
  await api.check(id)
  await sendDue()
  server.state.status = 200
  await api.check(id)
  await sendDue()
  await sendDue()
  expect(received.map(({ body }) => body.event)).toEqual(['DOWN', 'RECOVERED'])
  expect(received[0].body).toMatchObject({ incident: { service: { name: 'Shop' }, statusCode: 503, resolvedAt: null } })
  expect((await admin.get('/notifications').expect(200)).body.items).toMatchObject([
    { event: 'RECOVERED', status: 'SENT', channel: 'Hook', service: { name: 'Shop' } },
    { event: 'DOWN', status: 'SENT' },
  ])
})

test('tries again later, and gives up after five attempts', async () => {
  const { url, received, state } = await inbox(500)
  await channel(url)
  await api.check((await api.service((await switchable(503)).url)).id)
  await sendDue()
  await sendDue()
  expect(received).toHaveLength(1)
  expect(await api.prisma.notification.findFirst()).toMatchObject({ status: 'PENDING', attempts: 1, error: 'The channel answered 500' })

  const makeDue = () => api.prisma.notification.updateMany({ data: { nextAttemptAt: new Date(0) } })
  for (let i = 0; i < 5; i++) {
    await makeDue()
    await sendDue()
  }
  expect(received).toHaveLength(5)
  expect(await api.prisma.notification.findFirst()).toMatchObject({ status: 'FAILED', attempts: 5 })

  await api.prisma.notification.updateMany({ data: { status: 'PENDING', attempts: 1, nextAttemptAt: new Date(0) } })
  state.status = 200
  await sendDue()
  expect(await api.prisma.notification.findFirst()).toMatchObject({ status: 'SENT', error: null })
})

test('muted channels get nothing', async () => {
  const { url } = await inbox()
  const { body } = await channel(url)
  await admin.patch(`/channels/${body.id}`, { enabled: false }).expect(200)
  await api.check((await api.service((await switchable(503)).url)).id)
  expect(await api.prisma.notification.count()).toBe(0)
})

test('a test alert tells right away whether the channel works', async () => {
  const { url, state } = await inbox()
  const { id } = (await channel(url)).body
  expect((await admin.post(`/channels/${id}/test`).expect(200)).body).toMatchObject({ status: 'SENT', event: 'TEST', service: null })
  state.status = 404
  expect((await admin.post(`/channels/${id}/test`).expect(200)).body).toMatchObject({ status: 'FAILED', error: 'The channel answered 404' })
})

test('never returns the whole address, which works as a password', async () => {
  const url = 'https://hooks.slack.com/services/T000/B000/very-secret-token'
  const { body } = await admin.post('/channels', { name: 'Team', type: 'SLACK', url }).expect(201)
  expect(body.url).toBe('https://hooks.slack.com/…oken')
  expect(JSON.stringify((await admin.get('/channels').expect(200)).body)).not.toContain('secret')
})

test('each type of channel has its own addresses', async () => {
  for (const type of ['SLACK', 'DISCORD']) {
    await admin.post('/channels', { name: 'x', type, url: 'https://hooks.slack.com.evil.example/x' }).expect(400)
  }
  await admin.post('/channels', { name: 'x', type: 'WEBHOOK', url: 'file:///etc/passwd' }).expect(400)
})

test('the history survives its channel', async () => {
  const { id } = (await channel((await inbox()).url)).body
  await admin.post(`/channels/${id}/test`).expect(200)
  await admin.delete(`/channels/${id}`).expect(204)
  expect((await admin.get('/notifications').expect(200)).body.items).toMatchObject([{ channel: 'Hook', status: 'SENT' }])
})

test('names cannot mention people or hide links', () => {
  const notification = {
    event: 'DOWN',
    incident: {
      service: { name: '<!channel> @everyone', environment: 'Production', url: 'https://example.com' },
      error: 'TIMEOUT', statusCode: null, startedAt: new Date('2026-01-05T10:00:00Z'), resolvedAt: null,
    },
  } as unknown as FullNotification
  expect(compose('SLACK', notification)).toEqual({
    text: '🔴 &lt;!channel&gt; @everyone (Production) is down since 2026-01-05 10:00 UTC: it did not answer in time. https://example.com',
  })
  expect(compose('DISCORD', notification)).toMatchObject({ allowed_mentions: { parse: [] } })
})

test('writes durations for people', () => {
  const minutes = (count: number) => duration(new Date(0), new Date(count * 60_000))
  expect([0.2, 14, 60, 135].map(minutes)).toEqual(['1 min', '14 min', '1 h', '2 h 15 min'])
})
