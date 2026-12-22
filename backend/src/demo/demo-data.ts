import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common'
import { hashPassword } from '../auth/passwords.js'
import type { Prisma } from '../generated/prisma/client.js'
import { Settings } from '../settings.js'
import { addDays, startOfDay } from '../shared/days.js'
import { PrismaService, type Transaction } from '../shared/prisma.service.js'
import { channels, incidents, people, pipelines, pipelineStages, services } from './sample.js'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAYS = 90
/** One check a minute for a whole day. */
const DAY_CHECKS = 1440
/** The chart of the last 24 hours needs single checks. One every 5 minutes is enough to draw it. */
const SAMPLE_STEP = 5 * MINUTE

/** In demo mode, replaces everything with sample data on every start, so visitors can change it freely. */
@Injectable()
export class DemoData implements OnApplicationBootstrap {
  private readonly log = new Logger(DemoData.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: Settings,
  ) {}

  async onApplicationBootstrap() {
    // With several processes, only the one that runs the checks prepares the data.
    if (!this.settings.demo.enabled || !this.settings.checksEnabled) return
    const passwordHash = await hashPassword(this.settings.demo.password)
    await this.prisma.$transaction(
      async (tx) => {
        await this.refuseRealData(tx)
        await tx.$executeRaw`
          truncate users, services, checks, service_days, incidents, deployments, pipelines, pipeline_stages,
            channels, notifications, demo_data
          restart identity`
        await tx.user.createMany({ data: people.map((person) => ({ ...person, passwordHash })) })
        await this.fill(tx)
        await tx.demoData.create({ data: {} })
      },
      { timeout: 60_000 },
    )
    this.log.log('Demo data restored')
  }

  /** Demo mode deletes data, so it only accepts an empty database or one it filled itself. */
  private async refuseRealData(tx: Transaction) {
    if ((await tx.demoData.count()) > 0) return
    if ((await tx.user.count()) + (await tx.service.count()) > 0) {
      throw new Error(
        'DEMO_ENABLED is on, but this database has data that demo mode did not create. Turn it off or use an empty database.',
      )
    }
  }

  private async fill(tx: Transaction) {
    const now = Date.now()
    const today = startOfDay(new Date(now))
    const random = seededRandom()
    const ago = (ms: number) => new Date(now - ms)
    const downSince = ago(2.2 * HOUR)

    const ids = new Map<string, number>()
    for (const { name, description, path, environment, repository, down, paused } of services) {
      const { id } = await tx.service.create({
        data: {
          name,
          description,
          environment,
          repository,
          url: `http://localhost:${this.settings.port}/api/demo/${path}`,
          enabled: !paused,
          status: paused ? 'UNKNOWN' : down ? 'DOWN' : 'UP',
          failures: down ? 132 : 0,
          failingSince: down ? downSince : null,
          lastCheckAt: ago(paused ? 20 * 24 * HOUR : 5 * MINUTE),
          createdAt: addDays(today, -DAYS),
        },
      })
      ids.set(name, id)
    }

    const outages = incidents.map(({ daysAgo, minutes, ...incident }) => {
      // In working hours, UTC.
      const startedAt = new Date(addDays(today, -daysAgo).getTime() + (9 + Math.floor(random() * 9)) * HOUR + 17 * MINUTE)
      return { ...incident, serviceId: ids.get(incident.service)!, startedAt, resolvedAt: new Date(startedAt.getTime() + minutes * MINUTE) }
    })

    await tx.channel.createMany({ data: channels })
    const channelIds = (await tx.channel.findMany({ where: { enabled: true } })).map(({ id, name }) => ({ id, name }))
    const alerts: Prisma.NotificationCreateManyInput[] = []
    const addIncident = async (data: Prisma.IncidentUncheckedCreateInput & { startedAt: Date; resolvedAt?: Date }) => {
      const { id: incidentId } = await tx.incident.create({ data })
      const sent = (event: 'DOWN' | 'RECOVERED', from: Date) => {
        for (const { id, name } of channelIds) {
          const createdAt = new Date(from.getTime() + (event === 'DOWN' ? MINUTE : 0))
          alerts.push({
            channelId: id, channelName: name, incidentId, event, status: 'SENT', attempts: 1, createdAt,
            sentAt: new Date(createdAt.getTime() + 900),
          })
        }
      }
      sent('DOWN', data.startedAt)
      if (data.resolvedAt) sent('RECOVERED', data.resolvedAt)
    }
    for (const { serviceId, startedAt, resolvedAt, error, statusCode, note } of outages) {
      await addIncident({ serviceId, startedAt, resolvedAt, error, statusCode, note })
    }
    await addIncident({ serviceId: ids.get('Reports')!, startedAt: downSince, error: 'STATUS', statusCode: 503 })
    alerts.sort((a, b) => (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime())
    await tx.notification.createMany({ data: alerts })

    const days: Prisma.ServiceDayCreateManyInput[] = []
    const checks: Prisma.CheckCreateManyInput[] = []
    for (const { name, responseMs, down, paused } of services) {
      const serviceId = ids.get(name)!
      const time = () => Math.round(responseMs * (0.85 + random() * 0.4))
      const failed = (at: number) =>
        (down && at >= downSince.getTime()) ||
        outages.some((o) => o.serviceId === serviceId && at >= o.startedAt.getTime() && at < o.resolvedAt.getTime())

      for (let daysAgo = DAYS - 1; daysAgo >= (paused ? 20 : 0); daysAgo--) {
        const day = addDays(today, -daysAgo)
        const total = daysAgo === 0 ? Math.floor((now - today.getTime()) / MINUTE) : DAY_CHECKS
        if (total === 0) continue
        let failures = 0
        for (let i = 0; i < total; i++) if (failed(day.getTime() + i * MINUTE)) failures++
        days.push({ serviceId, day, checks: total, failures, totalResponseMs: (total - failures) * Math.round(responseMs * 1.05) })
      }
      if (paused) continue
      for (let at = now - 24 * HOUR; at < now - MINUTE; at += SAMPLE_STEP) {
        const ok = !failed(at)
        checks.push({
          serviceId, at: new Date(at), ok, responseMs: time(), statusCode: ok ? 200 : 503, error: ok ? null : 'STATUS',
        })
      }
    }
    await tx.serviceDay.createMany({ data: days })
    await tx.check.createMany({ data: checks })

    await this.fillPipelines(tx, ids, ago, random)
    for (const { serviceId, startedAt, afterDeployment } of outages) {
      if (!afterDeployment) continue
      const at = new Date(startedAt.getTime() - 4 * MINUTE)
      await tx.deployment.create({
        data: { serviceId, version: afterDeployment, status: 'SUCCEEDED', author: 'jcarter', startedAt: at, finishedAt: new Date(at.getTime() + 50_000) },
      })
    }
  }

  private async fillPipelines(tx: Transaction, ids: Map<string, number>, ago: (ms: number) => Date, random: () => number) {
    for (const [i, { repository, hoursAgo, branch, title, author, failedAt, version }] of pipelines.entries()) {
      const startedAt = ago(hoursAgo * HOUR)
      let clock = startedAt.getTime()
      const names = version ? pipelineStages : pipelineStages.slice(0, 3)
      const stages = names.map((name, position) => {
        const skipped = failedAt !== undefined && position > failedAt
        const from = new Date(clock)
        if (!skipped) clock += Math.round((25 + random() * 80) * 1000)
        return {
          name,
          externalId: String(position),
          status: skipped ? ('CANCELED' as const) : position === failedAt ? ('FAILED' as const) : ('SUCCEEDED' as const),
          startedAt: skipped ? null : from,
          finishedAt: skipped ? null : new Date(clock),
        }
      })
      const status = failedAt === undefined ? 'SUCCEEDED' : 'FAILED'
      const commit = Array.from({ length: 40 }, () => Math.floor(random() * 16).toString(16)).join('')
      await tx.pipeline.create({
        data: {
          repository, branch, title, author, commit, status, startedAt, finishedAt: new Date(clock),
          externalId: `demo-${i}`, name: 'CI', stages: { create: stages },
        },
      })
      const deploy = stages.find(({ name }) => name === 'Deploy')
      if (!version || !deploy?.startedAt) continue
      for (const { name } of services.filter((service) => service.repository === repository)) {
        await tx.deployment.create({
          data: { serviceId: ids.get(name)!, version, author, status: deploy.status, startedAt: deploy.startedAt, finishedAt: deploy.finishedAt },
        })
      }
    }
  }
}

/** The same sequence every time, so the demo always looks alike. */
function seededRandom() {
  let state = 42
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return state / 2_147_483_648
  }
}
