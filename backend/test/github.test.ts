import { afterAll, beforeAll, beforeEach, expect, test } from '@jest/globals'
import { createHmac } from 'node:crypto'
import request from 'supertest'
import { TestApi } from './client.js'

const secret = 'webhook-secret'
let api: TestApi
beforeAll(async () => { api = await TestApi.start({ GITHUB_WEBHOOK_SECRET: secret }) })
beforeEach(async () => {
  await api.clear()
  await api.service('https://shop.example.com', { repository: 'acme/shop' })
})
afterAll(() => api.stop())

const post = (event: string, body: object, key = secret) => {
  const text = JSON.stringify(body)
  return request(api.app.getHttpServer())
    .post('/api/webhooks/github')
    .set({ 'Content-Type': 'application/json', 'X-GitHub-Event': event })
    .set('X-Hub-Signature-256', `sha256=${createHmac('sha256', key).update(text).digest('hex')}`)
    .send(text)
}
const repository = { full_name: 'Acme/Shop' }
const run = (status: string, conclusion: string | null = null, extra: object = {}) => ({
  repository,
  workflow_run: {
    id: 9_876_543_210, run_attempt: 1, name: 'CI', display_title: 'Add coupons', head_branch: 'main', head_sha: 'a'.repeat(40),
    html_url: 'https://github.com/acme/shop/actions/runs/1', actor: { login: 'ana' }, status, conclusion,
    created_at: '2026-01-05T10:00:00Z', updated_at: '2026-01-05T10:03:00Z', ...extra,
  },
})
const job = (id: number, name: string, status: string, conclusion: string | null = null, attempt = 1) => ({
  repository,
  workflow_job: {
    id, run_id: 9_876_543_210, run_attempt: attempt, name, workflow_name: 'CI', head_branch: 'main', head_sha: 'a'.repeat(40), status, conclusion,
    created_at: '2026-01-05T10:00:00Z', started_at: `2026-01-05T10:0${id}:00Z`, completed_at: conclusion && `2026-01-05T10:0${id}:30Z`,
  },
})
const pipelines = async () => (await api.as(await api.person(`P${Math.random()}`)).get('/pipelines').expect(200)).body.items

test('only accepts events signed with the secret', async () => {
  await post('workflow_run', run('queued'), 'another').expect(401)
  await request(api.app.getHttpServer()).post('/api/webhooks/github').send(run('queued')).expect(401)
  expect(await api.prisma.pipeline.count()).toBe(0)
})

test('refuses every event when there is no secret', async () => {
  const other = await TestApi.start()
  await request(other.app.getHttpServer()).post('/api/webhooks/github').send({}).expect(403)
  await other.stop()
})

test('follows a pipeline and its stages, whatever order they arrive in', async () => {
  await post('workflow_job', job(2, 'Deploy', 'queued')).expect(200, { saved: true })
  await post('workflow_job', job(1, 'Tests', 'completed', 'success')).expect(200)
  await post('workflow_job', job(1, 'Tests', 'in_progress')).expect(200, { saved: false })
  await post('workflow_run', run('completed', 'failure')).expect(200)
  await post('workflow_run', run('in_progress')).expect(200, { saved: false })
  await post('workflow_job', job(2, 'Deploy', 'completed', 'failure')).expect(200)
  expect(await pipelines()).toMatchObject([
    {
      repository: 'acme/shop', title: 'Add coupons', author: 'ana', branch: 'main', status: 'FAILED', finishedAt: '2026-01-05T10:03:00.000Z',
      stages: [{ name: 'Tests', status: 'SUCCEEDED' }, { name: 'Deploy', status: 'FAILED' }],
    },
  ])
})

test('running it again starts from scratch', async () => {
  await post('workflow_job', job(1, 'Tests', 'completed', 'failure')).expect(200)
  await post('workflow_run', run('completed', 'failure')).expect(200)
  await post('workflow_job', job(3, 'Tests', 'in_progress', null, 2)).expect(200)
  await post('workflow_run', run('in_progress', null, { run_attempt: 2 })).expect(200)
  await post('workflow_run', run('completed', 'failure')).expect(200, { saved: false })
  expect(await pipelines()).toMatchObject([{ status: 'RUNNING', finishedAt: null, stages: [{ name: 'Tests', status: 'RUNNING' }] }])
})

test('simultaneous first events create one pipeline', async () => {
  await Promise.all([1, 2, 3, 4].map((id) => post('workflow_job', job(id, `Job ${id}`, 'in_progress')).expect(200)))
  expect((await pipelines())[0].stages).toHaveLength(4)
})

test('ignores other repositories and events', async () => {
  await post('workflow_run', { ...run('queued'), repository: { full_name: 'other/repo' } }).expect(200, { saved: false })
  await post('ping', { zen: 'x' }).expect(200, { saved: false })
})

test('records deployments of the service in that environment', async () => {
  const staging = await api.service('https://staging.example.com', { name: 'Staging', environment: 'Staging', repository: 'acme/shop' })
  const event = (state: string, environment = 'staging') => ({
    repository,
    deployment: { id: 77, ref: 'main', sha: 'abcdef1234567890', environment, creator: { login: 'ana' }, created_at: '2026-01-05T10:00:00Z' },
    deployment_status: { state, log_url: 'https://example.com/log', created_at: '2026-01-05T10:02:00Z' },
  })
  await post('deployment_status', event('in_progress')).expect(200, { saved: true })
  await post('deployment_status', event('success')).expect(200, { saved: true })
  await post('deployment_status', event('inactive')).expect(200, { saved: false })
  await post('deployment_status', event('success', 'preview')).expect(200, { saved: false })
  expect(await api.prisma.deployment.findMany()).toMatchObject([
    { serviceId: staging.id, version: 'abcdef1', status: 'SUCCEEDED', author: 'ana', finishedAt: new Date('2026-01-05T10:02:00Z') },
  ])
})
