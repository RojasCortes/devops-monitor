import { Injectable } from '@nestjs/common'
import { collectDefaultMetrics, Counter, Gauge, Histogram, Registry } from 'prom-client'
import type { CheckResult } from '../checks/checks.service.js'
import { Settings } from '../settings.js'
import { PrismaService } from '../shared/prisma.service.js'

const seconds = [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30]

/** What Prometheus collects from this process. */
@Injectable()
export class ChecksMetrics {
  readonly registry = new Registry()

  private readonly checks = new Counter({
    name: 'monitor_checks_total',
    help: 'Checks run, by service and result.',
    labelNames: ['service', 'result'],
    registers: [this.registry],
  })
  private readonly checkDuration = new Histogram({
    name: 'monitor_check_duration_seconds',
    help: 'Response time of the successful checks.',
    labelNames: ['service'],
    buckets: seconds,
    registers: [this.registry],
  })
  private readonly alerts = new Counter({
    name: 'monitor_alert_deliveries_total',
    help: 'Attempts to send an alert, by result.',
    labelNames: ['result'],
    registers: [this.registry],
  })
  private readonly requests = new Histogram({
    name: 'monitor_http_request_duration_seconds',
    help: 'Duration of the API requests, by route.',
    labelNames: ['method', 'route', 'status'],
    buckets: seconds,
    registers: [this.registry],
  })

  constructor(settings: Settings, prisma: PrismaService) {
    if (!settings.checksEnabled) return
    // Read from the database when Prometheus asks, so they are right even after a restart.
    // Only the process that runs the checks reports them, or they would be counted twice.
    const { registry } = this
    new Gauge({
      name: 'monitor_service_up',
      help: '1 when the service is available and 0 when it is down. Paused and unknown services are left out.',
      labelNames: ['service', 'environment'],
      registers: [registry],
      async collect() {
        const services = await prisma.service.findMany({ where: { enabled: true, status: { not: 'UNKNOWN' } } })
        this.reset()
        for (const { name, environment, status } of services) {
          this.set({ service: name, environment }, status === 'UP' ? 1 : 0)
        }
      },
    })
    new Gauge({
      name: 'monitor_open_incidents',
      help: 'Incidents that are not resolved.',
      registers: [registry],
      async collect() {
        this.set(await prisma.incident.count({ where: { resolvedAt: null } }))
      },
    })
    new Gauge({
      name: 'monitor_check_delay_seconds',
      help: 'How late the most overdue check is. It grows when checks stop running.',
      registers: [registry],
      async collect() {
        const next = await prisma.service.aggregate({ where: { enabled: true }, _min: { nextCheckAt: true } })
        const due = next._min.nextCheckAt?.getTime() ?? Infinity
        this.set(Math.max(0, (Date.now() - due) / 1000))
      },
    })
  }

  /** Memory, processor and event loop. Started once per process, since tests create many applications. */
  collectProcess() {
    collectDefaultMetrics({ register: this.registry })
  }

  checked(service: string, { ok, responseMs }: CheckResult) {
    this.checks.inc({ service, result: ok ? 'ok' : 'failed' })
    if (ok) this.checkDuration.observe({ service }, responseMs / 1000)
  }

  alerted(result: 'sent' | 'failed') {
    this.alerts.inc({ result })
  }

  requested(method: string, route: string, status: number, durationMs: number) {
    this.requests.observe({ method, route, status }, durationMs / 1000)
  }
}
