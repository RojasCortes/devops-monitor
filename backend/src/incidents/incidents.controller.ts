import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsIn, IsInt } from 'class-validator'
import { AdminOnly } from '../auth/auth.guard.js'
import type { Incident, Prisma } from '../generated/prisma/client.js'
import { CheckError } from '../generated/prisma/enums.js'
import { notFound } from '../shared/api-error.js'
import { PrismaService } from '../shared/prisma.service.js'
import { Id, LongText, message, Optional, PageQuery, toPage, type Page } from '../shared/validation.js'

/** A deployment this close before an incident may have caused it. */
const SUSPECT_MS = 60 * 60_000

class IncidentQuery extends PageQuery {
  @Optional()
  @IsIn(['open', 'resolved'], message)
  state?: 'open' | 'resolved'

  @Optional()
  @Type(() => Number)
  @IsInt(message)
  serviceId?: number
}

class UpdateIncidentRequest {
  /** What happened and how it was fixed. */
  @LongText(1000)
  note: string
}

export class IncidentResponse {
  id: number
  service: { id: number; name: string; environment: string }
  startedAt: Date
  resolvedAt: Date | null
  error: CheckError
  statusCode: number | null
  note: string
  /** The last deployment of the service in the hour before the incident, if any. */
  deploymentBefore: { version: string; at: Date } | null
}

export const serviceName = { select: { id: true, name: true, environment: true } } as const
type FullIncident = Incident & { service: IncidentResponse['service'] }

/** Adds to each incident the deployment that came just before it. */
export async function withDeployments(prisma: PrismaService, incidents: FullIncident[]): Promise<IncidentResponse[]> {
  if (incidents.length === 0) return []
  const deployments = await prisma.deployment.findMany({
    where: {
      OR: incidents.map(({ serviceId, startedAt }) => ({
        serviceId,
        startedAt: { gte: new Date(startedAt.getTime() - SUSPECT_MS), lte: startedAt },
      })),
    },
    orderBy: { startedAt: 'desc' },
  })
  return incidents.map(({ id, service, startedAt, resolvedAt, error, statusCode, note }) => {
    const before = deployments.find(
      (deployment) =>
        deployment.serviceId === service.id &&
        deployment.startedAt <= startedAt &&
        deployment.startedAt.getTime() >= startedAt.getTime() - SUSPECT_MS,
    )
    const deploymentBefore = before ? { version: before.version, at: before.startedAt } : null
    return { id, service, startedAt, resolvedAt, error, statusCode, note, deploymentBefore }
  })
}

@ApiTags('Incidents')
@ApiBearerAuth()
@Controller('incidents')
export class IncidentsController {
  constructor(private readonly prisma: PrismaService) {}

  /** Incidents, newest first. */
  @Get()
  async list(@Query() query: IncidentQuery): Promise<Page<IncidentResponse>> {
    const where: Prisma.IncidentWhereInput = {
      serviceId: query.serviceId,
      ...(query.state && { resolvedAt: query.state === 'open' ? null : { not: null } }),
    }
    const [incidents, total] = await Promise.all([
      this.prisma.incident.findMany({
        where,
        include: { service: serviceName },
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        skip: query.page * query.size,
        take: query.size,
      }),
      this.prisma.incident.count({ where }),
    ])
    return toPage(await withDeployments(this.prisma, incidents), total, query)
  }

  /** Write down what happened. Administrators only. */
  @AdminOnly()
  @Patch(':id')
  async update(@Param('id', Id) id: number, @Body() { note }: UpdateIncidentRequest): Promise<IncidentResponse> {
    const { count } = await this.prisma.incident.updateMany({ where: { id }, data: { note } })
    if (count === 0) throw notFound('incidentNotFound')
    const incident = await this.prisma.incident.findUniqueOrThrow({ where: { id }, include: { service: serviceName } })
    return (await withDeployments(this.prisma, [incident]))[0]
  }
}
