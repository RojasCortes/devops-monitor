import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from '@jest/globals'
import { TestApi } from './client.js'
import { stopTargets, switchable } from './targets.js'

let api: TestApi
let admin: Awaited<ReturnType<TestApi['person']>>
beforeAll(async () => { api = await TestApi.start() })
beforeEach(async () => {
  await api.clear()
  admin = await api.person('Root', 'ADMIN')
})
afterEach(stopTargets)
afterAll(() => api.stop())

const shop = { name: 'Shop', url: 'https://shop.example.com/health' }

test('registers a service with sensible defaults, due right away', async () => {
  const { body } = await api.as(admin).post('/services', { ...shop, repository: 'Acme/Shop' }).expect(201)
  expect(body).toMatchObject({
    ...shop, repository: 'acme/shop', environment: 'Production', intervalSeconds: 60, failureThreshold: 2, status: 'UNKNOWN', enabled: true,
  })
  const { nextCheckAt } = await api.prisma.service.findFirstOrThrow()
  expect(nextCheckAt.getTime()).toBeLessThanOrEqual(Date.now())
})

test.each([
  ['url', 'example.com'], ['url', 'ftp://example.com'], ['url', 'file:///etc/passwd'], ['url', 'tcp://example.com'],
  ['url', 'https://user:secret@example.com'], ['repository', 'https://github.com/acme/shop'], ['intervalSeconds', 5],
  ['timeoutSeconds', 31], ['failureThreshold', 0], ['expectedStatus', 1000], ['name', ' '],
])('refuses %s = %s', async (field, value) => {
  const { body } = await api.as(admin).post('/services', { ...shop, [field]: value }).expect(400)
  expect(Object.keys(body.errors)).toEqual([field])
})

test('the timeout must fit in the interval, also when only one of them changes', async () => {
  await api.as(admin).post('/services', { ...shop, intervalSeconds: 30, timeoutSeconds: 30 }).expect(400)
  const { id } = await api.service(shop.url, { intervalSeconds: 60, timeoutSeconds: 30 })
  await api.as(admin).patch(`/services/${id}`, { intervalSeconds: 30 }).expect(400)
})

test('names are not repeated', async () => {
  await api.as(admin).post('/services', shop).expect(201)
  const { body } = await api.as(admin).post('/services', shop).expect(409)
  expect(body.errors.name).toBeTruthy()
})

test('viewers read everything and change nothing', async () => {
  const viewer = api.as(await api.person('Ana'))
  const { id } = await api.service(shop.url)
  for (const path of ['/dashboard', '/services', `/services/${id}`, `/services/${id}/response-times`, '/incidents', '/deployments', '/pipelines', '/channels', '/notifications']) {
    await viewer.get(path).expect(200)
    await api.as().get(path).expect(401)
  }
  await viewer.post('/services', { ...shop, name: 'Other' }).expect(403)
  await viewer.patch(`/services/${id}`, { enabled: false }).expect(403)
  await viewer.delete(`/services/${id}`).expect(403)
  await viewer.post(`/services/${id}/check`).expect(403)
  await viewer.patch('/incidents/1', { note: 'x' }).expect(403)
  await viewer.post('/deployments', { serviceId: id, version: 'v1', status: 'FAILED' }).expect(403)
  await viewer.post('/channels', { name: 'x', type: 'WEBHOOK', url: 'https://example.com' }).expect(403)
})

test('checks on demand, and pausing closes the incident', async () => {
  const { url } = await switchable(500)
  const { id } = await api.service(url)
  await api.as(admin).post(`/services/${id}/check`).expect(200)
  const down = (await api.as(admin).get(`/services/${id}`).expect(200)).body
  expect(down).toMatchObject({ status: 'DOWN', uptime: 0, uptimes: { day: 0, week: 0, month: 0, quarter: 0 } })
  expect(down.days).toHaveLength(30)
  expect(down.days.at(-1)).toMatchObject({ checks: 1, failures: 1 })

  const { body } = await api.as(admin).patch(`/services/${id}`, { enabled: false }).expect(200)
  expect(body).toMatchObject({ enabled: false, status: 'UNKNOWN' })
  expect(await api.prisma.incident.count({ where: { resolvedAt: null } })).toBe(0)
  await api.as(admin).post(`/services/${id}/check`).expect(409)
})

test('editing other details keeps the state', async () => {
  const { id } = await api.service((await switchable()).url)
  await api.check(id)
  const { body } = await api.as(admin).patch(`/services/${id}`, { name: 'Store', repository: '' }).expect(200)
  expect(body).toMatchObject({ name: 'Store', status: 'UP', repository: null })
  const moved = await api.as(admin).patch(`/services/${id}`, { url: shop.url }).expect(200)
  expect(moved.body.status).toBe('UNKNOWN')
})

test('response times cover 24 hours, with gaps where nothing was checked', async () => {
  const { id } = await api.service((await switchable()).url)
  await api.check(id)
  const { body } = await api.as(admin).get(`/services/${id}/response-times`).expect(200)
  expect(body).toHaveLength(96)
  expect(body.at(-1)).toMatchObject({ checks: 1, failures: 0 })
  expect(body.at(-1).responseMs).toEqual(expect.any(Number))
  expect(body[0]).toMatchObject({ checks: 0, responseMs: null })
})

test('the dashboard sums up the services', async () => {
  const empty = (await api.as(admin).get('/dashboard').expect(200)).body
  expect(empty).toMatchObject({ up: 0, down: 0, other: 0, uptime: null, responseMs: null, openIncidents: [] })
  const good = await api.service((await switchable()).url, { name: 'Good' })
  const bad = await api.service((await switchable(500)).url, { name: 'Bad' })
  await api.service(shop.url, { name: 'Paused', enabled: false })
  for (const { id } of [good, bad]) await api.check(id)
  const { body } = await api.as(admin).get('/dashboard').expect(200)
  expect(body).toMatchObject({ up: 1, down: 1, other: 1, uptime: 0.5, openIncidents: [{ service: { name: 'Bad' } }], recentIncidents: [] })
  expect(body.hours).toHaveLength(24)
  expect(body.days.at(-1)).toMatchObject({ checks: 2, failures: 1 })
})

test('an incident shows the deployment just before it, and keeps a note', async () => {
  const { id } = await api.service((await switchable(500)).url)
  await api.as(admin).post('/deployments', { serviceId: id, version: 'v1.4.2', status: 'SUCCEEDED' }).expect(201)
  await api.check(id)
  const old = new Date('2026-01-05T10:00:00Z')
  await api.prisma.incident.create({ data: { serviceId: id, startedAt: old, resolvedAt: old, error: 'DNS' } })

  const { items } = (await api.as(admin).get('/incidents').expect(200)).body
  expect(items).toMatchObject([{ id: 1, deploymentBefore: { version: 'v1.4.2' } }, { id: 2, deploymentBefore: null }])
  expect((await api.as(admin).get('/incidents?state=open').expect(200)).body.totalItems).toBe(1)
  await api.as(admin).patch('/incidents/1', { note: ' Rolled back. ' }).expect(200)
  expect((await api.prisma.incident.findUniqueOrThrow({ where: { id: 1 } })).note).toBe('Rolled back.')
  await api.as(admin).patch('/incidents/99', { note: '' }).expect(404)
})

test('deleting a service deletes its history', async () => {
  const { id } = await api.service((await switchable(500)).url)
  await api.check(id)
  await api.as(admin).delete(`/services/${id}`).expect(204)
  expect(await api.prisma.check.count()).toBe(0)
  await api.as(admin).delete(`/services/${id}`).expect(404)
})
