import { Controller, Get } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { DeploymentResponse, toDeployment } from '../deployments/deployments.controller.js'
import { IncidentResponse, serviceName, withDeployments } from '../incidents/incidents.controller.js'
import { DayResponse } from '../services/services.dto.js'
import { firstOf, lastDays, uptimeOf } from '../services/uptime.js'
import { addDays } from '../shared/days.js'
import { PrismaService } from '../shared/prisma.service.js'

const DAYS = 30
const HOUR = 3_600_000

export class DashboardResponse {
  up: number
  down: number
  /** Paused, or without enough checks yet. */
  other: number
  /** Share of successful checks in the last 24 hours, from 0 to 1. Null without checks. */
  uptime: number | null
  /** Average of the last 24 hours. Null without checks. */
  responseMs: number | null
  /** The last 24 hours, one by one. */
  hours: { at: Date; responseMs: number | null }[]
  /** All the services together, in the last 30 days. */
  days: DayResponse[]
  openIncidents: IncidentResponse[]
  recentIncidents: IncidentResponse[]
  recentDeployments: DeploymentResponse[]
}

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly prisma: PrismaService) {}

  /** Summary of every service. */
  @Get()
  async get(): Promise<DashboardResponse> {
    const now = Date.now()
    const firstHour = Math.floor(now / HOUR) * HOUR - 23 * HOUR
    const [services, days, recent, hours, incidents, deployments] = await Promise.all([
      this.prisma.service.groupBy({ by: ['status'], _count: true }),
      this.prisma.serviceDay.groupBy({
        by: ['day'],
        where: { day: { gte: firstOf(DAYS) } },
        _sum: { checks: true, failures: true },
      }),
      this.prisma.check.groupBy({
        by: ['ok'],
        where: { at: { gte: addDays(new Date(now), -1) } },
        _count: true,
        _avg: { responseMs: true },
      }),
      this.prisma.$queryRaw<{ hour: number; response_ms: number }[]>`
        select floor(extract(epoch from at) / 3600)::int as hour, round(avg(response_ms))::int as response_ms
        from checks where ok and at >= ${new Date(firstHour)} group by hour`,
      this.prisma.incident.findMany({
        where: { OR: [{ resolvedAt: null }, { startedAt: { gte: addDays(new Date(now), -DAYS) } }] },
        include: { service: serviceName },
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.deployment.findMany({
        include: { service: serviceName },
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        take: 5,
      }),
    ])

    const count = (status: string) => services.find((group) => group.status === status)?._count ?? 0
    const byHour = new Map(hours.map(({ hour, response_ms }) => [hour * HOUR, response_ms]))
    const open = incidents.filter(({ resolvedAt }) => !resolvedAt)
    const resolved = incidents.filter(({ resolvedAt }) => resolvedAt)

    return {
      up: count('UP'),
      down: count('DOWN'),
      other: count('UNKNOWN'),
      uptime: uptimeOf(recent.map(({ ok, _count }) => ({ checks: _count, failures: ok ? 0 : _count }))),
      responseMs: Math.round(recent.find(({ ok }) => ok)?._avg.responseMs ?? NaN) || null,
      hours: Array.from({ length: 24 }, (_, i) => {
        const at = firstHour + i * HOUR
        return { at: new Date(at), responseMs: byHour.get(at) ?? null }
      }),
      days: lastDays(DAYS, days.map(({ day, _sum }) => ({ day, checks: _sum.checks ?? 0, failures: _sum.failures ?? 0 }))),
      openIncidents: await withDeployments(this.prisma, open),
      recentIncidents: await withDeployments(this.prisma, resolved.slice(0, 5)),
      recentDeployments: deployments.map(toDeployment),
    }
  }
}
