import { afterEach, expect, test } from '@jest/globals'
import { createServer } from 'node:net'
import { Outbound } from '../src/shared/outbound.js'
import { TestApi } from './client.js'
import { stopTargets, target } from './targets.js'

const anywhere = new Outbound(TestApi.settings())
const guarded = new Outbound(TestApi.settings({ ALLOW_PRIVATE_TARGETS: 'false' }))
afterEach(stopTargets)

test('measures an answer without following redirects', async () => {
  const { url } = await target((_, response) => setTimeout(() => response.writeHead(302, { Location: 'http://10.0.0.1/' }).end(), 60))
  const { statusCode, responseMs } = await anywhere.request({ url, timeoutMs: 2000 })
  expect(statusCode).toBe(302)
  expect(responseMs).toBeGreaterThanOrEqual(50)
})

test('gives up when the answer takes too long', async () => {
  const { url } = await target(() => {})
  await expect(anywhere.request({ url, timeoutMs: 100 })).rejects.toMatchObject({ code: 'TIMEOUT' })
})

test('tells apart why it could not connect', async () => {
  const { url, stop } = await target(() => {})
  await expect(anywhere.request({ url: url.replace('http', 'https'), timeoutMs: 2000 })).rejects.toMatchObject({ code: 'TLS' })
  await stop()
  await expect(anywhere.request({ url, timeoutMs: 2000 })).rejects.toMatchObject({ code: 'CONNECTION' })
  await expect(anywhere.request({ url: 'http://nothing.invalid/', timeoutMs: 5000 })).rejects.toMatchObject({ code: 'DNS' })
})

test('checks that a TCP port is open', async () => {
  const server = createServer().listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const { port } = server.address() as { port: number }
  await anywhere.tcp(`tcp://127.0.0.1:${port}`, 2000)
  await new Promise((resolve) => server.close(resolve))
  await expect(anywhere.tcp(`tcp://127.0.0.1:${port}`, 2000)).rejects.toMatchObject({ code: 'CONNECTION' })
})

test.each([
  'http://127.0.0.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://10.1.2.3/', 'http://192.168.1.1/', 'http://172.20.0.1/',
  'http://169.254.169.254/latest/meta-data/', 'http://0.0.0.0/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/',
  'http://[64:ff9b::7f00:1]/', 'http://[fd00::1]/', 'http://localhost/',
])('refuses the internal address %s', async (url) => {
  await expect(guarded.request({ url, timeoutMs: 2000 })).rejects.toMatchObject({ code: 'BLOCKED' })
})

test.each(['tcp://127.0.0.1:5432', 'tcp://localhost:5432', 'tcp://2130706433:5432', 'tcp://[::1]:5432'])(
  'refuses the internal port %s',
  async (url) => {
    await expect(guarded.tcp(url, 2000)).rejects.toMatchObject({ code: 'BLOCKED' })
  },
)

test('the demo only reaches its own simulated services', async () => {
  const demo = new Outbound(TestApi.settings({ ALLOW_PRIVATE_TARGETS: 'false', DEMO_ENABLED: 'true', PORT: '9' }))
  await expect(demo.request({ url: 'http://localhost:9/api/demo/store', timeoutMs: 2000 })).rejects.toMatchObject({ code: 'CONNECTION' })
  for (const url of ['http://localhost:9/api/health', 'http://localhost:9/api/demo/../health', 'http://localhost:10/api/demo/store']) {
    await expect(demo.request({ url, timeoutMs: 2000 })).rejects.toMatchObject({ code: 'BLOCKED' })
  }
})
