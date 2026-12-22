import { Controller, Headers, HttpCode, Post, Req, type RawBodyRequest } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import type { Request } from 'express'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { Public } from '../auth/auth.guard.js'
import type { RunStatus } from '../generated/prisma/enums.js'
import { Settings } from '../settings.js'
import { ApiError, forbidden } from '../shared/api-error.js'
import { PrismaService, type Transaction } from '../shared/prisma.service.js'

type Repository = { full_name: string }
type Outcome = { status: string; conclusion: string | null }
type RunEvent = {
  repository: Repository
  workflow_run: Outcome & {
    id: number
    run_attempt: number
    name: string | null
    display_title?: string
    head_branch: string | null
    head_sha: string
    html_url: string
    actor?: { login: string } | null
    run_started_at?: string
    created_at: string
    updated_at: string
  }
}
type JobEvent = {
  repository: Repository
  workflow_job: Outcome & {
    id: number
    run_id: number
    run_attempt: number
    name: string
    workflow_name: string | null
    head_branch: string | null
    head_sha: string
    created_at: string
    started_at: string | null
    completed_at: string | null
  }
}
type DeploymentEvent = {
  repository: Repository
  deployment: { id: number; ref: string; sha: string; environment: string; creator?: { login: string } | null; created_at: string }
  deployment_status: { state: string; log_url?: string; target_url?: string; created_at: string }
}

const finished = (status: RunStatus) => status !== 'QUEUED' && status !== 'RUNNING'
const progress = (status: RunStatus) => (status === 'QUEUED' ? 0 : status === 'RUNNING' ? 1 : 2)

function toStatus({ status, conclusion }: Outcome): RunStatus {
  if (status !== 'completed') return status === 'in_progress' ? 'RUNNING' : 'QUEUED'
  if (conclusion === 'success' || conclusion === 'neutral') return 'SUCCEEDED'
  return conclusion === 'cancelled' || conclusion === 'skipped' || conclusion === 'stale' ? 'CANCELED' : 'FAILED'
}

const deploymentStates: Record<string, RunStatus | undefined> = {
  queued: 'QUEUED',
  pending: 'QUEUED',
  waiting: 'QUEUED',
  in_progress: 'RUNNING',
  success: 'SUCCEEDED',
  failure: 'FAILED',
  error: 'FAILED',
}

/** Receives the events GitHub sends, signed with the secret in the settings. They may arrive in any order. */
@ApiExcludeController()
@Public()
@Controller('webhooks/github')
export class GitHubController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: Settings,
  ) {}

  @HttpCode(200)
  @Post()
  async receive(
    @Req() request: RawBodyRequest<Request>,
    @Headers('X-Hub-Signature-256') signature = '',
    @Headers('X-GitHub-Event') event = '',
  ) {
    if (!this.settings.githubWebhookSecret) throw forbidden('forbidden')
    if (!request.rawBody || !this.isSigned(request.rawBody, signature)) throw new ApiError(401, ['unauthorized'])
    return { saved: await this.save(event, request.body) }
  }

  private isSigned(body: Buffer, signature: string) {
    const expected = Buffer.from(`sha256=${createHmac('sha256', this.settings.githubWebhookSecret).update(body).digest('hex')}`)
    const received = Buffer.from(signature)
    return received.length === expected.length && timingSafeEqual(received, expected)
  }

  /** Returns whether the event was of use. Only repositories of a registered service are kept. */
  private async save(event: string, body: unknown): Promise<boolean> {
    if (event !== 'workflow_run' && event !== 'workflow_job' && event !== 'deployment_status') return false
    const repository = (body as { repository: Repository }).repository.full_name.toLowerCase()
    const services = await this.prisma.service.findMany({ where: { repository } })
    if (services.length === 0) return false

    if (event === 'deployment_status') {
      const { deployment } = body as DeploymentEvent
      // The same repository can be deployed to several environments, each with its own service.
      const ids = services
        .filter(({ environment }) => environment.toLowerCase() === deployment.environment.toLowerCase())
        .map(({ id }) => id)
      return this.saveDeployment(ids, body as DeploymentEvent)
    }
    return this.prisma.$transaction(async (tx) => {
      const run = event === 'workflow_run' ? (body as RunEvent).workflow_run.id : (body as JobEvent).workflow_job.run_id
      // Events of the same run wait for each other. Its row may not exist yet, so there is nothing else to lock.
      await tx.$queryRaw`select pg_advisory_xact_lock(${BigInt(run)})::text`
      return event === 'workflow_run'
        ? this.saveRun(tx, repository, body as RunEvent)
        : this.saveJob(tx, repository, body as JobEvent)
    })
  }

  private async saveRun(tx: Transaction, repository: string, { workflow_run: run }: RunEvent) {
    const status = toStatus(run)
    const externalId = String(run.id)
    const attempt = run.run_attempt
    const current = await tx.pipeline.findUnique({ where: { externalId } })
    if (current && (attempt < current.attempt || (attempt === current.attempt && progress(status) < progress(current.status)))) {
      return false
    }
    if (current && attempt > current.attempt) await tx.pipelineStage.deleteMany({ where: { pipelineId: current.id } })
    const data = {
      attempt,
      status,
      name: cut(run.name ?? 'Workflow', 120),
      branch: cut(run.head_branch ?? '', 255),
      commit: run.head_sha,
      title: cut(run.display_title ?? '', 200),
      author: cut(run.actor?.login ?? '', 80),
      url: run.html_url,
      startedAt: new Date(run.run_started_at ?? run.created_at),
      finishedAt: finished(status) ? new Date(run.updated_at) : null,
    }
    await tx.pipeline.upsert({ where: { externalId }, create: { ...data, repository, externalId }, update: data })
    return true
  }

  private async saveJob(tx: Transaction, repository: string, { workflow_job: job }: JobEvent) {
    const externalId = String(job.run_id)
    let pipeline = await tx.pipeline.findUnique({ where: { externalId } })
    if (pipeline && job.run_attempt < pipeline.attempt) return false
    if (!pipeline || job.run_attempt > pipeline.attempt) {
      // It arrived before the event of its run, which will complete the rest.
      const data = { attempt: job.run_attempt, status: 'QUEUED' as const, startedAt: new Date(job.created_at), finishedAt: null }
      if (pipeline) await tx.pipelineStage.deleteMany({ where: { pipelineId: pipeline.id } })
      pipeline = await tx.pipeline.upsert({
        where: { externalId },
        create: {
          ...data,
          repository,
          externalId,
          name: cut(job.workflow_name ?? 'Workflow', 120),
          branch: cut(job.head_branch ?? '', 255),
          commit: job.head_sha,
          url: `https://github.com/${repository}/actions/runs/${externalId}`,
        },
        update: data,
      })
    }
    const status = toStatus(job)
    const key = { pipelineId_externalId: { pipelineId: pipeline.id, externalId: String(job.id) } }
    const current = await tx.pipelineStage.findUnique({ where: key })
    if (current && progress(status) < progress(current.status)) return false
    const data = {
      status,
      name: cut(job.name, 120),
      startedAt: status === 'QUEUED' || !job.started_at ? null : new Date(job.started_at),
      finishedAt: job.completed_at ? new Date(job.completed_at) : null,
    }
    await tx.pipelineStage.upsert({
      where: key,
      create: { ...data, pipelineId: pipeline.id, externalId: String(job.id) },
      update: data,
    })
    return true
  }

  private async saveDeployment(serviceIds: number[], { deployment, deployment_status: change }: DeploymentEvent) {
    // "inactive" only says that a newer deployment replaced it.
    const status = deploymentStates[change.state]
    if (!status || serviceIds.length === 0) return false
    const externalId = String(deployment.id)
    for (const serviceId of serviceIds) {
      const data = {
        status,
        url: change.log_url || change.target_url || null,
        finishedAt: finished(status) ? new Date(change.created_at) : null,
      }
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`select pg_advisory_xact_lock(${BigInt(deployment.id)})::text`
        const key = { externalId_serviceId: { externalId, serviceId } }
        const current = await tx.deployment.findUnique({ where: key })
        if (current && progress(status) < progress(current.status)) return
        await tx.deployment.upsert({
          where: key,
          create: {
            ...data,
            serviceId,
            externalId,
            // A tag says more than a commit. A branch says less.
            version: /^v?\d/.test(deployment.ref) ? cut(deployment.ref, 80) : deployment.sha.slice(0, 7),
            author: cut(deployment.creator?.login ?? 'GitHub', 80),
            startedAt: new Date(deployment.created_at),
          },
          update: data,
        })
      })
    }
    return true
  }
}

const cut = (text: string, max: number) => text.slice(0, max)
