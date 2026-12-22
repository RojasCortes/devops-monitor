import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from '@jest/globals'
import { ChecksService, type CheckResult } from '../src/checks/checks.service.js'
import { Worker } from '../src/checks/worker.js'
import { TestApi } from './client.js'
import { stopTargets, switchable, target } from './targets.js'

let api: TestApi
let checks: ChecksService
beforeAll(async () => {
  api = await TestApi.start()
  checks = api.app.get(ChecksService)
})
beforeEach(() => api.clear())
afterEach(stopTargets)
afterAll(() => api.stop())

const result = (minute: number, ok: boolean): CheckResult => ({
  at: new Date(Date.UTC(2026, 0, 5, 10, minute)),
  ok,
  responseMs: 100,
  statusCode: ok ? 200 : 500,
  error: ok ? null : 'STATUS',
})
const state = async (id: number) => (await api.prisma.service.findUniqueOrThrow({ where: { id } })).status

test('a service goes down, opens one incident and recovers', async () => {
  const { url, state: server } = await switchable()
  const { id } = await api.service(url)
  await api.check(id)
  expect(await state(id)).toBe('UP')

  server.status = 500
  await api.check(id)
  await api.check(id)
  expect(await state(id)).toBe('DOWN')
  expect(await api.prisma.incident.findMany()).toMatchObject([{ serviceId: id, error: 'STATUS', statusCode: 500, resolvedAt: null }])

  server.status = 200
  await api.check(id)
  expect(await state(id)).toBe('UP')
  expect((await api.prisma.incident.findFirstOrThrow()).resolvedAt).not.toBeNull()
})

test('waits for enough failures in a row, and dates the incident at the first one', async () => {
  const service = await api.service('http://example.com', { failureThreshold: 3 })
  for (const [minute, ok] of [[0, true], [1, false], [2, false], [3, true], [4, false], [5, false]] as const) {
    await checks.record(service, result(minute, ok))
  }
  expect(await state(service.id)).toBe('UP')
  expect(await api.prisma.incident.count()).toBe(0)
  await checks.record(service, result(6, false))
  expect(await state(service.id)).toBe('DOWN')
  expect((await api.prisma.incident.findFirstOrThrow()).startedAt).toEqual(result(4, false).at)
})

test('a particular status can be the expected one', async () => {
  const { url } = await switchable(401)
  const { id } = await api.service(url, { expectedStatus: 401 })
  expect(await api.check(id)).toMatchObject({ ok: true, statusCode: 401 })
})

test('adds up the results of each day', async () => {
  const service = await api.service('http://example.com')
  for (const [minute, ok] of [[0, true], [1, true], [2, false]] as const) await checks.record(service, result(minute, ok))
  await checks.record(service, { ...result(0, true), at: new Date(Date.UTC(2026, 0, 6)) })
  expect(await api.prisma.serviceDay.findMany({ orderBy: { day: 'asc' } })).toMatchObject([
    { day: new Date(Date.UTC(2026, 0, 5)), checks: 3, failures: 1, totalResponseMs: 200n },
    { day: new Date(Date.UTC(2026, 0, 6)), checks: 1, failures: 0 },
  ])
})

test('simultaneous results open a single incident and count every check', async () => {
  const service = await api.service('http://example.com')
  const at = new Date()
  await Promise.all(Array.from({ length: 8 }, () => checks.record(service, { ...result(0, false), at })))
  expect(await api.prisma.incident.count()).toBe(1)
  expect(await api.prisma.serviceDay.findFirst()).toMatchObject({ checks: 8, failures: 8 })
})

test('ignores results that arrive too late to mean anything', async () => {
  const service = await api.service('http://example.com')
  await checks.record(service, result(5, true))
  await checks.record(service, result(4, false))
  await checks.record({ ...service, url: 'http://old.example.com' }, result(6, false))
  await api.prisma.service.update({ where: { id: service.id }, data: { enabled: false } })
  await checks.record(service, result(7, false))
  await api.prisma.service.delete({ where: { id: service.id } })
  await checks.record(service, result(8, false))
  expect(await api.prisma.incident.count()).toBe(0)
})

test('two processes never take the same service', async () => {
  const past = new Date(Date.now() - 1000)
  for (let i = 0; i < 10; i++) await api.service('http://example.com', { name: `S${i}`, nextCheckAt: past })
  await api.service('http://example.com', { name: 'Paused', nextCheckAt: past, enabled: false })
  await api.service('http://example.com', { name: 'Later' })
  const claimed = (await Promise.all([checks.claimDue(6), checks.claimDue(6), checks.claimDue(6)])).flat().map(({ id }) => id)
  expect(new Set(claimed).size).toBe(claimed.length)
  claimed.push(...(await checks.claimDue(20)).map(({ id }) => id))
  expect(claimed.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  expect(await checks.claimDue(20)).toEqual([])
})

test('the worker runs what is due, and finishes it before stopping', async () => {
  const other = await TestApi.start()
  let arrived = () => {}
  const called = new Promise<void>((resolve) => (arrived = resolve))
  const { url } = await target((_, response) => {
    arrived()
    setTimeout(() => response.end(), 200)
  })
  const { id } = await api.service(url, { nextCheckAt: new Date() })
  other.app.get(Worker).start()
  await called
  await other.stop()
  expect(await state(id)).toBe('UP')
})

test('deletes old checks but not their totals', async () => {
  const service = await api.service('http://example.com')
  await checks.record(service, { ...result(0, true), at: new Date(Date.now() - 8 * 86_400_000) })
  await checks.record(service, { ...result(0, true), at: new Date() })
  await checks.deleteOld()
  expect(await api.prisma.check.count()).toBe(1)
  expect(await api.prisma.serviceDay.count()).toBe(2)
})
