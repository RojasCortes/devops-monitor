import { Body, Controller, Get, Post, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsIn, IsInt } from 'class-validator'
import { AdminOnly, SignedInUser, type CurrentUser } from '../auth/auth.guard.js'
import type { Deployment } from '../generated/prisma/client.js'
import { RunStatus } from '../generated/prisma/enums.js'
import { fieldError } from '../shared/api-error.js'
import { PrismaService } from '../shared/prisma.service.js'
import { message, Optional, PageQuery, RequiredText, toPage, type Page } from '../shared/validation.js'
import { serviceName } from '../incidents/incidents.controller.js'

class DeploymentQuery extends PageQuery {
  @Optional()
  @Type(() => Number)
  @IsInt(message)
  serviceId?: number
}

class CreateDeploymentRequest {
  @IsInt(message)
  serviceId: number

  /** Such as v1.4.2, or a commit. */
  @RequiredText(80)
  version: string

  @IsIn(['SUCCEEDED', 'FAILED'], message)
  status: 'SUCCEEDED' | 'FAILED'
}

export class DeploymentResponse {
  id: number
  service: { id: number; name: string; environment: string }
  version: string
  status: RunStatus
  author: string
  url: string | null
  startedAt: Date
  finishedAt: Date | null
}

export const toDeployment = (
  { id, version, status, author, url, startedAt, finishedAt, service }: Deployment & { service: DeploymentResponse['service'] },
): DeploymentResponse => ({ id, service, version, status, author, url, startedAt, finishedAt })

@ApiTags('Deployments')
@ApiBearerAuth()
@Controller('deployments')
export class DeploymentsController {
  constructor(private readonly prisma: PrismaService) {}

  /** Deployments, newest first. */
  @Get()
  async list(@Query() query: DeploymentQuery): Promise<Page<DeploymentResponse>> {
    const where = { serviceId: query.serviceId }
    const [items, total] = await Promise.all([
      this.prisma.deployment.findMany({
        where,
        include: { service: serviceName },
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        skip: query.page * query.size,
        take: query.size,
      }),
      this.prisma.deployment.count({ where }),
    ])
    return toPage(items.map(toDeployment), total, query)
  }

  /** Record a deployment that GitHub did not report. Administrators only. */
  @AdminOnly()
  @Post()
  async create(
    @SignedInUser() { name }: CurrentUser,
    @Body() { serviceId, version, status }: CreateDeploymentRequest,
  ): Promise<DeploymentResponse> {
    if (!(await this.prisma.service.findUnique({ where: { id: serviceId } }))) {
      throw fieldError(400, 'serviceId', 'serviceNotFound')
    }
    const now = new Date()
    return toDeployment(
      await this.prisma.deployment.create({
        data: { serviceId, version, status, author: name, startedAt: now, finishedAt: now },
        include: { service: serviceName },
      }),
    )
  }
}
