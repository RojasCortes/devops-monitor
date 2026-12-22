import { Injectable } from '@nestjs/common'
import { ChecksService } from '../checks/checks.service.js'
import type { Service, ServiceDay } from '../generated/prisma/client.js'
import { Settings } from '../settings.js'
import { conflict, fieldError, notFound } from '../shared/api-error.js'
import { addDays } from '../shared/days.js'
import { isUniqueViolation, PrismaService } from '../shared/prisma.service.js'
import type {
  CreateServiceRequest,
  ResponseTimePoint,
  ServiceDetailResponse,
  ServiceResponse,
  ServiceSummaryResponse,
  UpdateServiceRequest,
} from './services.dto.js'
import { firstOf, lastDays, uptimeOf } from './uptime.js'

const DAYS = 30
/** Visitors of the demo can add services, but not enough to overload its server or anyone else's. */
const DEMO_LIMIT = 15
const MINUTE = 60_000

@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly checks: ChecksService,
    private readonly settings: Settings,
  ) {}

  async list(): Promise<ServiceSummaryResponse[]> {
    const services = await this.prisma.service.findMany({
      include: { days: { where: { day: { gte: firstOf(DAYS) } } } },
      orderBy: { name: 'asc' },
    })
    return services.map(toSummary)
  }

  async get(id: number): Promise<ServiceDetailResponse> {
    const service = await this.prisma.service.findUnique({
      where: { id },
      include: { days: { where: { day: { gte: firstOf(90) } } } },
    })
    if (!service) throw notFound('serviceNotFound')
    const since = (count: number) => uptimeOf(service.days.filter(({ day }) => day >= firstOf(count)))
    // The last 24 hours cross two days, so they come from the single checks.
    const recent = await this.prisma.check.groupBy({
      by: ['ok'],
      where: { serviceId: id, at: { gte: addDays(new Date(), -1) } },
      _count: true,
    })
    const day = uptimeOf(recent.map(({ ok, _count }) => ({ checks: _count, failures: ok ? 0 : _count })))
    return { ...toSummary(service), uptimes: { day, week: since(7), month: since(30), quarter: since(90) } }
  }

  /** The last 24 hours in steps of 15 minutes, including the ones without checks. */
  async responseTimes(id: number): Promise<ResponseTimePoint[]> {
    await this.find(id)
    const step = 15 * MINUTE
    const end = Math.floor(Date.now() / step) * step
    const start = new Date(end - 95 * step)
    const rows = await this.prisma.$queryRaw<{ slot: number; response_ms: number | null; checks: number; failures: number }[]>`
      select floor(extract(epoch from at) / 900)::int as slot,
        round(avg(response_ms) filter (where ok))::int as response_ms,
        count(*)::int as checks,
        (count(*) filter (where not ok))::int as failures
      from checks where service_id = ${id} and at >= ${start}
      group by slot`
    const bySlot = new Map(rows.map((row) => [row.slot * step, row]))
    return Array.from({ length: 96 }, (_, i) => {
      const at = start.getTime() + i * step
      const row = bySlot.get(at)
      return { at: new Date(at), responseMs: row?.response_ms ?? null, checks: row?.checks ?? 0, failures: row?.failures ?? 0 }
    })
  }

  async create(request: CreateServiceRequest): Promise<ServiceResponse> {
    checkTimes(request)
    if (this.settings.demo.enabled && (await this.prisma.service.count()) >= DEMO_LIMIT) {
      throw conflict('demoServices', DEMO_LIMIT)
    }
    const { repository, ...data } = request
    return toService(
      await this.unlessNameTaken(this.prisma.service.create({ data: { ...data, repository: normalize(repository) } })),
    )
  }

  async update(id: number, request: UpdateServiceRequest): Promise<ServiceResponse> {
    const { repository, ...rest } = request
    // The fields left out of the request are present as undefined.
    const changes = Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined)) as typeof rest
    const updated = this.prisma.$transaction(async (tx) => {
      // Waits for a result that is being saved.
      await tx.$queryRaw`select 1 from services where id = ${id} for update`
      const service = await tx.service.findUnique({ where: { id } })
      if (!service) throw notFound('serviceNotFound')
      const next = { ...service, ...changes }
      checkTimes(next)

      // What is known about the old address, or from before a pause, says nothing about now.
      const restart = next.url !== service.url || next.enabled !== service.enabled
      if (restart) {
        await tx.incident.updateMany({ where: { serviceId: id, resolvedAt: null }, data: { resolvedAt: new Date() } })
      }
      return tx.service.update({
        where: { id },
        data: {
          ...changes,
          ...(repository !== undefined && { repository: normalize(repository) }),
          ...(restart && { status: 'UNKNOWN', failures: 0, failingSince: null, lastResponseMs: null }),
          // The new settings apply from now, not after the old interval.
          nextCheckAt: new Date(),
        },
      })
    })
    return toService(await this.unlessNameTaken(updated))
  }

  async delete(id: number) {
    const { count } = await this.prisma.service.deleteMany({ where: { id } })
    if (count === 0) throw notFound('serviceNotFound')
  }

  async checkNow(id: number) {
    const service = await this.find(id)
    if (!service.enabled) throw conflict('servicePaused')
    return this.checks.run(service)
  }

  private async find(id: number) {
    const service = await this.prisma.service.findUnique({ where: { id } })
    if (!service) throw notFound('serviceNotFound')
    return service
  }

  private unlessNameTaken(saved: Promise<Service>) {
    return saved.catch((error: unknown) => {
      throw isUniqueViolation(error) ? fieldError(409, 'name', 'serviceNameTaken') : error
    })
  }
}

function checkTimes({ timeoutSeconds, intervalSeconds }: Pick<Service, 'timeoutSeconds' | 'intervalSeconds'>) {
  if (timeoutSeconds >= intervalSeconds) throw fieldError(400, 'timeoutSeconds', 'timeoutTooLong')
}

const normalize = (repository: string | undefined) => repository?.toLowerCase() || null

export const toService = (service: Service): ServiceResponse => ({
  id: service.id,
  name: service.name,
  description: service.description,
  url: service.url,
  environment: service.environment,
  repository: service.repository,
  intervalSeconds: service.intervalSeconds,
  timeoutSeconds: service.timeoutSeconds,
  failureThreshold: service.failureThreshold,
  expectedStatus: service.expectedStatus,
  enabled: service.enabled,
  status: service.status,
  lastCheckAt: service.lastCheckAt,
  lastResponseMs: service.lastResponseMs,
})

function toSummary(service: Service & { days: ServiceDay[] }): ServiceSummaryResponse {
  const days = lastDays(DAYS, service.days)
  return { ...toService(service), uptime: uptimeOf(days), days }
}
