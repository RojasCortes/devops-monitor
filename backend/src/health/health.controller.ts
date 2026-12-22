import { Controller, Get, Res } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'
import { Public } from '../auth/auth.guard.js'
import { PrismaService } from '../shared/prisma.service.js'

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Whether the API and its database work. Answers 503 when the database does not. */
  @Get()
  async check(@Res({ passthrough: true }) response: Response) {
    const status = await this.prisma.$queryRaw`select 1`.then(
      () => 'UP',
      () => 'DOWN',
    )
    if (status === 'DOWN') response.status(503)
    return { status, components: { db: { status } } }
  }
}
