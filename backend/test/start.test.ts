import { afterEach, beforeEach, expect, test } from '@jest/globals'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { DemoData } from '../src/demo/demo-data.js'
import { ChecksMetrics } from '../src/metrics/metrics.js'
import { serveMetrics } from '../src/metrics/server.js'
import { Settings } from '../src/settings.js'
import { TestApi } from './client.js'

let api: TestApi | undefined
const start = async (...options: Parameters<typeof TestApi.start>) => (api = await TestApi.start(...options))
beforeEach(async () => {
  await (await start()).clear()
  await api!.stop()
})
afterEach(() => api?.stop())

const demo = { DEMO_ENABLED: 'true', DEMO_PASSWORD: 'demo-password' }

test('refuses missing or weak settings', () => {
  expect(() => new Settings({ JWT_SECRET: 'x'.repeat(32) })).toThrow('DATABASE_URL')
  expect(() => new Settings({ DATABASE_URL: 'x', JWT_SECRET: 'short' })).toThrow('JWT_SECRET')
  expect(() => new Settings({ DATABASE_URL: 'x', JWT_SECRET: 'x'.repeat(32), CHECK_RETENTION_DAYS: 'a' })).toThrow('RETENTION')
})

test('creates the first administrator once', async () => {
  const admin = { ADMIN_EMAIL: 'Root@example.com', ADMIN_PASSWORD: 'first password' }
  await (await start(admin)).as().post('/auth/login', { email: 'root@example.com', password: 'first password' }).expect(200)
  await api!.stop()
  await start({ ...admin, ADMIN_EMAIL: 'second@example.com' })
  expect(await api!.prisma.user.count()).toBe(1)
})

test('demo mode fills the database and restores it', async () => {
  await start(demo)
  const { body } = await api!.as().post('/auth/login', { email: 'demo@example.com', password: demo.DEMO_PASSWORD }).expect(200)
  const visitor = api!.as(undefined, { Authorization: `Bearer ${body.accessToken}` })
  const summary = (await visitor.get('/dashboard')).body
  expect(summary).toMatchObject({ up: 4, down: 1, other: 1, openIncidents: [{ service: { name: 'Reports' } }] })
  expect(summary.uptime).toBeGreaterThan(0.9)
  expect(summary.recentIncidents.length).toBeGreaterThan(2)
  const { items } = (await visitor.get('/incidents')).body
  expect(items.some((incident: { deploymentBefore: unknown }) => incident.deploymentBefore)).toBe(true)
  expect(await api!.prisma.check.count({ where: { at: { gt: new Date() } } })).toBe(0)

  await visitor.delete('/services/1').expect(204)
  await api!.app.get(DemoData).onApplicationBootstrap()
  await visitor.get('/services/1').expect(200)
})

test('demo visitors cannot change accounts, send alerts or add services without limit', async () => {
  await start(demo)
  const { body } = await api!.as().post('/auth/login', { email: 'demo@example.com', password: demo.DEMO_PASSWORD })
  const visitor = api!.as(undefined, { Authorization: `Bearer ${body.accessToken}` })
  await visitor.post('/users', { name: 'X', email: 'x@example.com', password: 'a long password', role: 'ADMIN' }).expect(403)
  await visitor.patch('/users/2', { active: false }).expect(403)
  await visitor.post('/channels', { name: 'X', type: 'WEBHOOK', url: 'https://example.com' }).expect(403)
  await visitor.patch('/channels/1', { url: 'https://example.com' }).expect(403)
  await visitor.post('/channels/1/test').expect(403)
  const statuses: number[] = []
  for (let i = 0; i < 10; i++) statuses.push((await visitor.post('/services', { name: `S${i}`, url: 'https://example.com' })).status)
  expect(statuses).toEqual([...Array(9).fill(201), 409])
})

test('simulated services only answer in the demo', async () => {
  await start()
  await api!.as().get('/demo/store').expect(404)
  await api!.stop()
  await start(demo)
  await api!.as().get('/demo/store').expect(200)
  await api!.as().get('/demo/reports').expect(503)
  await api!.as().get('/demo/other').expect(404)
})

test('metrics describe the services and the requests, on their own port', async () => {
  await start()
  const { id } = await api!.service('http://127.0.0.1:9/', { name: 'Closed port' })
  await api!.check(id)
  await api!.as().get('/services/1').expect(401)
  const server = await serveMetrics(api!.app.get(ChecksMetrics), 0)
  const { text } = await request(server).get('/metrics').expect(200)
  server.closeAllConnections()
  server.close()
  expect(text).toContain('monitor_service_up{service="Closed port",environment="Production"} 0')
  expect(text).toContain('monitor_open_incidents 1')
  expect(text).toContain('monitor_checks_total{service="Closed port",result="failed"} 1')
  expect(text).toMatch(/monitor_http_request_duration_seconds_count\{method="GET",route="\/api\/services\/:id",status="401"\} 1/)
  await api!.as().get('/metrics').expect(404)
})

test('demo mode refuses a database with real data', async () => {
  await start()
  await api!.person('Ana')
  await expect(TestApi.start(demo)).rejects.toThrow('did not create')
  expect(await api!.prisma.user.count()).toBe(1)
})

test('serves the web client next to the API', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'web-'))
  mkdirSync(join(folder, 'assets'))
  writeFileSync(join(folder, 'index.html'), '<title>Client page</title><script>theme()</script>')
  writeFileSync(join(folder, 'assets/app-1a2b.js'), '//')
  const server = (await start({}, folder)).app.getHttpServer()

  for (const path of ['/', '/login', '/services/12']) {
    const page = await request(server).get(path).expect(200, /Client page/).expect('Cache-Control', 'no-cache')
    expect(page.headers['content-security-policy']).toMatch(/script-src 'self' 'sha256-/)
  }
  await request(server).head('/login').expect(200)
  await request(server).get('/assets/app-1a2b.js').expect(200).expect('Cache-Control', /immutable/)
  await request(server).get('/assets/old.js').expect(404)
  await request(server).get('/api/unknown').expect(404).expect('Content-Type', /problem\+json/)
  await request(server).get('/api/docs').expect(200)
})
