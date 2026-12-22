import { Injectable, Logger } from '@nestjs/common'
import type { ChannelType } from '../generated/prisma/enums.js'
import type { Prisma } from '../generated/prisma/client.js'
import { ChecksMetrics } from '../metrics/metrics.js'
import { Settings } from '../settings.js'
import { Outbound, OutboundError } from '../shared/outbound.js'
import { PrismaService, type Transaction } from '../shared/prisma.service.js'
import { compose } from './messages.js'

/** Minutes to wait after each failed attempt. After the last one the alert is given up. */
const RETRY_MINUTES = [1, 5, 15, 60]
const TIMEOUT_MS = 10_000

export const notificationInclude = {
  channel: true,
  incident: { include: { service: { select: { id: true, name: true, url: true, environment: true } } } },
} satisfies Prisma.NotificationInclude

export type FullNotification = Prisma.NotificationGetPayload<{ include: typeof notificationInclude }>

/**
 * Alerts are written with the change they report and sent afterwards, so a restart or a channel
 * that is down does not lose them. One may be sent twice if the server stops right after sending it.
 */
@Injectable()
export class AlertsService {
  private readonly log = new Logger('Alerts')

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbound: Outbound,
    private readonly metrics: ChecksMetrics,
    private readonly settings: Settings,
  ) {}

  async queue(tx: Transaction, incidentId: number, event: 'DOWN' | 'RECOVERED') {
    const channels = await tx.channel.findMany({ where: { enabled: true } })
    await tx.notification.createMany({
      data: channels.map(({ id, name }) => ({ channelId: id, channelName: name, incidentId, event })),
    })
  }

  /** Sends a test right away and returns how it went. */
  async test(channel: { id: number; name: string }) {
    const { id } = await this.prisma.notification.create({
      data: {
        channelId: channel.id,
        channelName: channel.name,
        event: 'TEST',
        // Counted as the only attempt, so the worker does not send it as well.
        attempts: RETRY_MINUTES.length + 1,
        nextAttemptAt: new Date(Date.now() + 60_000),
      },
    })
    await this.send(id)
    return this.prisma.notification.findUniqueOrThrow({ where: { id }, include: notificationInclude })
  }

  /** Takes alerts to send. If this process dies while sending, they are due again after a minute. */
  async claimDue(limit: number): Promise<number[]> {
    // The demo's channels are made up.
    if (this.settings.demo.enabled) return []
    const claimed = await this.prisma.$queryRaw<{ id: number }[]>`
      update notifications set attempts = attempts + 1, next_attempt_at = now() + interval '1 minute'
      where id in (
        select id from notifications where status = 'PENDING' and next_attempt_at <= now()
        order by next_attempt_at limit ${limit} for update skip locked
      )
      returning id`
    return claimed.map(({ id }) => id)
  }

  async send(id: number) {
    const notification = await this.prisma.notification.findUnique({ where: { id }, include: notificationInclude })
    if (!notification) return
    const { channel, attempts } = notification
    const error = channel ? await this.post(channel, notification) : 'The channel was deleted'
    if (!error) {
      await this.finish(id, { status: 'SENT', sentAt: new Date(), error: null })
      this.metrics.alerted('sent')
      return
    }
    const wait = channel ? RETRY_MINUTES[attempts - 1] : undefined
    this.log.warn({ message: 'Alert not sent', alert: id, channel: notification.channelName, error, attempts })
    this.metrics.alerted('failed')
    await this.finish(
      id,
      wait === undefined ? { status: 'FAILED', error } : { error, nextAttemptAt: new Date(Date.now() + wait * 60_000) },
    )
  }

  /** The alert may be gone, if its service was deleted in the meantime. */
  private finish(id: number, data: Prisma.NotificationUpdateManyMutationInput) {
    return this.prisma.notification.updateMany({ where: { id }, data })
  }

  /** Returns what went wrong, if anything. */
  private async post({ type, url }: { type: ChannelType; url: string }, notification: FullNotification) {
    try {
      const { statusCode } = await this.outbound.request({ url, timeoutMs: TIMEOUT_MS, json: compose(type, notification) })
      return statusCode >= 200 && statusCode < 300 ? undefined : `The channel answered ${statusCode}`
    } catch (error) {
      if (!(error instanceof OutboundError)) throw error
      return reasons[error.code]
    }
  }
}

const reasons: Record<OutboundError['code'], string> = {
  TIMEOUT: 'The channel did not answer in time',
  DNS: 'The address of the channel does not exist',
  CONNECTION: 'Could not connect to the channel',
  TLS: 'The certificate of the channel is not valid',
  BLOCKED: 'The channel is on an internal address',
}
