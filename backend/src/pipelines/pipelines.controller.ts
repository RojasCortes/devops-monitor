import { Controller, Get, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { IsEnum } from 'class-validator'
import type { Pipeline, PipelineStage } from '../generated/prisma/client.js'
import { RunStatus } from '../generated/prisma/enums.js'
import { PrismaService } from '../shared/prisma.service.js'
import { LongText, message, Optional, PageQuery, toPage, type Page } from '../shared/validation.js'

class PipelineQuery extends PageQuery {
  /** As owner/name. */
  @Optional()
  @LongText(140)
  repository?: string

  @Optional()
  @IsEnum(RunStatus, message)
  status?: RunStatus
}

export class StageResponse {
  name: string
  status: RunStatus
  startedAt: Date | null
  finishedAt: Date | null
}

export class PipelineResponse {
  id: number
  repository: string
  name: string
  branch: string
  commit: string
  title: string
  author: string
  url: string | null
  status: RunStatus
  startedAt: Date
  finishedAt: Date | null
  stages: StageResponse[]
}

const toPipeline = (pipeline: Pipeline & { stages: PipelineStage[] }): PipelineResponse => ({
  id: pipeline.id,
  repository: pipeline.repository,
  name: pipeline.name,
  branch: pipeline.branch,
  commit: pipeline.commit,
  title: pipeline.title,
  author: pipeline.author,
  url: pipeline.url,
  status: pipeline.status,
  startedAt: pipeline.startedAt,
  finishedAt: pipeline.finishedAt,
  stages: pipeline.stages
    .sort(inOrder)
    .map(({ name, status, startedAt, finishedAt }) => ({ name, status, startedAt, finishedAt })),
})

/** By when they began, and the ones that have not begun last. */
const inOrder = (a: PipelineStage, b: PipelineStage) =>
  (a.startedAt?.getTime() ?? 8.64e15) - (b.startedAt?.getTime() ?? 8.64e15) ||
  a.externalId.localeCompare(b.externalId, 'en', { numeric: true })

@ApiTags('Pipelines')
@ApiBearerAuth()
@Controller('pipelines')
export class PipelinesController {
  constructor(private readonly prisma: PrismaService) {}

  /** Pipeline runs with their stages, newest first. */
  @Get()
  async list(@Query() query: PipelineQuery): Promise<Page<PipelineResponse>> {
    const where = { repository: query.repository?.toLowerCase(), status: query.status }
    const [items, total] = await Promise.all([
      this.prisma.pipeline.findMany({
        where,
        include: { stages: true },
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        skip: query.page * query.size,
        take: query.size,
      }),
      this.prisma.pipeline.count({ where }),
    ])
    return toPage(items.map(toPipeline), total, query)
  }
}
