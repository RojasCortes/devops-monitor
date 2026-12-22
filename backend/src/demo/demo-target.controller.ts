import { Controller, Get, Param, Res } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import type { Response } from 'express'
import { setTimeout as wait } from 'node:timers/promises'
import { Public } from '../auth/auth.guard.js'
import { Settings } from '../settings.js'
import { notFound } from '../shared/api-error.js'
import { services } from './sample.js'

const MINUTE = 60_000

/** Whether the unstable service fails at this moment: minutes 10 to 14 and 40 to 44 of each hour. */
export const failsAt = (instant: number) => {
  const minute = Math.floor(instant / MINUTE) % 30
  return minute >= 10 && minute < 14
}

/** The services that the demo monitors. They only exist in demo mode. */
@ApiExcludeController()
@Public()
@Controller('demo')
export class DemoTargetController {
  constructor(private readonly settings: Settings) {}

  @Get(':path')
  async answer(@Param('path') path: string, @Res() response: Response) {
    const service = this.settings.demo.enabled && services.find((sample) => sample.path === path)
    if (!service) throw notFound('notFound')
    const down = service.down || (service.unstable && failsAt(Date.now()))
    await wait(service.responseMs * (0.8 + Math.random() * 0.5))
    response.status(down ? 503 : 200).json({ status: down ? 'DOWN' : 'UP' })
  }
}
