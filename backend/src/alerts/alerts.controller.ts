import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { IsBoolean, IsEnum, IsUrl } from 'class-validator'
import { AdminOnly } from '../auth/auth.guard.js'
import type { Channel } from '../generated/prisma/client.js'
import { AlertEvent, ChannelType, DeliveryStatus } from '../generated/prisma/enums.js'
import { Settings } from '../settings.js'
import { fieldError, forbidden, notFound } from '../shared/api-error.js'
import { PrismaService } from '../shared/prisma.service.js'
import { Id, message, Optional, PageQuery, RequiredText, toPage, type Page } from '../shared/validation.js'
import { AlertsService, notificationInclude, type FullNotification } from './alerts.service.js'

const WebhookUrl = () => IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false }, { message: 'invalid' })

export class CreateChannelRequest {
  @RequiredText(80)
  name: string

  @IsEnum(ChannelType, message)
  type: ChannelType

  /** The address Slack or Discord gives for an incoming webhook, or any that accepts a JSON POST. */
  @WebhookUrl()
  @RequiredText(500)
  url: string
}

export class UpdateChannelRequest {
  @Optional()
  @RequiredText(80)
  name?: string

  @Optional()
  @WebhookUrl()
  @RequiredText(500)
  url?: string

  @Optional()
  @IsBoolean(message)
  enabled?: boolean
}

export class ChannelResponse {
  id: number
  name: string
  type: ChannelType
  /** Only the start and the last characters, because whoever knows the address can post to the channel. */
  url: string
  enabled: boolean
}

export class NotificationResponse {
  id: number
  channel: string
  event: AlertEvent
  status: DeliveryStatus
  attempts: number
  error: string | null
  createdAt: Date
  sentAt: Date | null
  /** Null in a test. */
  service: { id: number; name: string } | null
}

const toChannel = ({ id, name, type, url, enabled }: Channel): ChannelResponse => ({
  id,
  name,
  type,
  url: `${new URL(url).origin}/…${url.length > 40 ? url.slice(-4) : ''}`,
  enabled,
})

const toNotification = (notification: FullNotification): NotificationResponse => {
  const { id, channelName, event, status, attempts, error, createdAt, sentAt, incident } = notification
  const service = incident && { id: incident.service.id, name: incident.service.name }
  return { id, channel: channelName, event, status, attempts: event === 'TEST' ? 1 : attempts, error, createdAt, sentAt, service }
}

@ApiTags('Alerts')
@ApiBearerAuth()
@Controller()
export class AlertsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly alerts: AlertsService,
    private readonly settings: Settings,
  ) {}

  /** Where alerts are sent. */
  @Get('channels')
  async list(): Promise<ChannelResponse[]> {
    return (await this.prisma.channel.findMany({ orderBy: { id: 'asc' } })).map(toChannel)
  }

  /** Add a channel. Administrators only. */
  @AdminOnly()
  @Post('channels')
  async create(@Body() request: CreateChannelRequest): Promise<ChannelResponse> {
    this.refuseInDemo()
    checkAddress(request.type, request.url)
    return toChannel(await this.prisma.channel.create({ data: { ...request } }))
  }

  /** Change, mute or unmute a channel. Administrators only. */
  @AdminOnly()
  @Patch('channels/:id')
  async update(@Param('id', Id) id: number, @Body() request: UpdateChannelRequest): Promise<ChannelResponse> {
    this.refuseInDemo()
    const channel = await this.find(id)
    if (request.url !== undefined) checkAddress(channel.type, request.url)
    return toChannel(await this.prisma.channel.update({ where: { id }, data: { ...request } }))
  }

  /** Delete a channel. The alerts already sent stay in the history. Administrators only. */
  @AdminOnly()
  @HttpCode(204)
  @Delete('channels/:id')
  async delete(@Param('id', Id) id: number) {
    this.refuseInDemo()
    await this.find(id)
    await this.prisma.channel.delete({ where: { id } })
  }

  /** Send a test alert and get its result. Administrators only. */
  @AdminOnly()
  @HttpCode(200)
  @Post('channels/:id/test')
  async test(@Param('id', Id) id: number): Promise<NotificationResponse> {
    this.refuseInDemo()
    return toNotification(await this.alerts.test(await this.find(id)))
  }

  /** Alerts sent, waiting or given up, newest first. */
  @Get('notifications')
  async history(@Query() query: PageQuery): Promise<Page<NotificationResponse>> {
    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({
        include: notificationInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: query.page * query.size,
        take: query.size,
      }),
      this.prisma.notification.count(),
    ])
    return toPage(items.map(toNotification), total, query)
  }

  /** Visitors of the demo could otherwise make its server post anywhere. */
  private refuseInDemo() {
    if (this.settings.demo.enabled) throw forbidden('demoChannels')
  }

  private async find(id: number) {
    const channel = await this.prisma.channel.findUnique({ where: { id } })
    if (!channel) throw notFound('channelNotFound')
    return channel
  }
}

function checkAddress(type: ChannelType, url: string) {
  if (type === 'SLACK' && !url.startsWith('https://hooks.slack.com/')) throw fieldError(400, 'url', 'slackUrl')
  if (type === 'DISCORD' && !url.startsWith('https://discord.com/api/webhooks/')) throw fieldError(400, 'url', 'discordUrl')
}
