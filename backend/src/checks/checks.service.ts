import { Injectable, Logger } from '@nestjs/common'
import { AlertsService } from '../alerts/alerts.service.js'
import type { Service } from '../generated/prisma/client.js'
import type { CheckError } from '../generated/prisma/enums.js'
import { ChecksMetrics } from '../metrics/metrics.js'
import { Settings } from '../settings.js'
import { addDays, startOfDay } from '../shared/days.js'
import { Outbound, OutboundError } from '../shared/outbound.js'
import { PrismaService } from '../shared/prisma.service.js'

export type CheckResult = {
  at: Date
  ok: boolean
  responseMs: number
  statusCode: number | null
  error: CheckError | null
}

/** Runs the checks and turns their results into states and incidents. */
@Injectable()
export class ChecksService {
  private readonly log = new Logger('Checks')

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbound: Outbound,
    private readonly alerts: AlertsService,
    private readonly metrics: ChecksMetrics,
    private readonly settings: Settings,
  ) {}

  /** Takes services whose turn has come. Two processes never take the same one. */
  async claimDue(limit: number): Promise<Service[]> {
    const claimed = await this.prisma.$queryRaw<{ id: number }[]>`
      update services set next_check_at = now() + make_interval(secs => interval_seconds)
      where id in (
        select id from services where enabled and next_check_at <= now()
        order by next_check_at limit ${limit} for update skip locked
      )
      returning id`
    if (claimed.length === 0) return []
    return this.prisma.service.findMany({ where: { id: { in: claimed.map(({ id }) => id) } } })
  }

  async run(service: Service) {
    const result = await this.check(service)
    this.metrics.checked(service.name, result)
    await this.record(service, result)
    return result
  }

  private async check({ url, timeoutSeconds, expectedStatus }: Service): Promise<CheckResult> {
    const at = new Date()
    const start = performance.now()
    try {
      if (url.startsWith('tcp:')) {
        const { responseMs } = await this.outbound.tcp(url, timeoutSeconds * 1000)
        return { at, ok: true, responseMs, statusCode: null, error: null }
      }
      const { statusCode, responseMs } = await this.outbound.request({ url, timeoutMs: timeoutSeconds * 1000 })
      const ok = expectedStatus === null ? statusCode >= 200 && statusCode < 400 : statusCode === expectedStatus
      return { at, ok, responseMs, statusCode, error: ok ? null : 'STATUS' }
    } catch (error) {
      if (!(error instanceof OutboundError)) throw error
      return { at, ok: false, responseMs: Math.round(performance.now() - start), statusCode: null, error: error.code }
    }
  }

  /**
   * Saves a result with everything that follows from it: daily totals, state, incident and alerts.
   * Results of the same service are saved one after the other.
   */
  async record({ id, url }: Pick<Service, 'id' | 'url'>, result: CheckResult) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`select 1 from services where id = ${id} for update`
      const service = await tx.service.findUnique({ where: { id } })
      // While the check ran, the service was deleted, paused or pointed elsewhere, or a later check was saved.
      if (!service?.enabled || service.url !== url || (service.lastCheckAt && service.lastCheckAt > result.at)) return

      const { at, ok, responseMs, statusCode, error } = result
      await tx.check.create({ data: { serviceId: id, at, ok, responseMs, statusCode, error } })
      const total = ok ? responseMs : 0
      await tx.serviceDay.upsert({
        where: { serviceId_day: { serviceId: id, day: startOfDay(at) } },
        create: { serviceId: id, day: startOfDay(at), checks: 1, failures: ok ? 0 : 1, totalResponseMs: total },
        update: { checks: { increment: 1 }, failures: { increment: ok ? 0 : 1 }, totalResponseMs: { increment: total } },
      })

      const failures = ok ? 0 : service.failures + 1
      const failingSince = ok ? null : (service.failingSince ?? at)
      const status = ok ? 'UP' : failures >= service.failureThreshold ? 'DOWN' : service.status
      await tx.service.update({
        where: { id },
        data: { status, failures, failingSince, lastCheckAt: at, lastResponseMs: ok ? responseMs : null },
      })

      const open = await tx.incident.findFirst({ where: { serviceId: id, resolvedAt: null } })
      if (status === 'DOWN' && !open) {
        // It began with the first failure, not when there were enough of them to be sure.
        const incident = await tx.incident.create({
          data: { serviceId: id, startedAt: failingSince!, error: error!, statusCode },
        })
        await this.alerts.queue(tx, incident.id, 'DOWN')
        this.log.warn({ message: 'Incident opened', service: service.name, incident: incident.id, error, statusCode })
      }
      if (ok && open) {
        await tx.incident.update({ where: { id: open.id }, data: { resolvedAt: at } })
        await this.alerts.queue(tx, open.id, 'RECOVERED')
        this.log.log({ message: 'Incident resolved', service: service.name, incident: open.id })
      }
    })
  }

  /** Deletes the single checks that are too old. The daily totals stay. */
  async deleteOld() {
    const { count } = await this.prisma.check.deleteMany({
      where: { at: { lt: addDays(new Date(), -this.settings.checkRetentionDays) } },
    })
    if (count > 0) this.log.log({ message: 'Old checks deleted', count })
  }
}
