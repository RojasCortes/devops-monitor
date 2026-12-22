import type { ChannelType, CheckError } from '../generated/prisma/enums.js'
import type { FullNotification } from './alerts.service.js'

const causes: Record<CheckError, string> = {
  TIMEOUT: 'it did not answer in time',
  DNS: 'its domain name could not be found',
  CONNECTION: 'the connection was refused or closed',
  TLS: 'its certificate is not valid',
  STATUS: 'it answered with an unexpected status',
  BLOCKED: 'it points to an internal address, which is not allowed',
}

export function duration(from: Date, to: Date) {
  const minutes = Math.max(1, Math.round((to.getTime() - from.getTime()) / 60_000))
  const hours = Math.floor(minutes / 60)
  return [hours > 0 && `${hours} h`, (minutes % 60 > 0 || hours === 0) && `${minutes % 60} min`].filter(Boolean).join(' ')
}

function textOf({ event, incident }: FullNotification) {
  if (!incident) return 'Test alert from DevOps Monitor. This channel works.'
  const { service, error, statusCode, startedAt, resolvedAt } = incident
  const name = `${service.name} (${service.environment})`
  if (event === 'RECOVERED') return `✅ ${name} is back. It was down for ${duration(startedAt, resolvedAt ?? new Date())}.`
  const since = startedAt.toISOString().slice(0, 16).replace('T', ' ')
  return `🔴 ${name} is down since ${since} UTC: ${causes[error]}${statusCode ? ` (${statusCode})` : ''}. ${service.url}`
}

/** The body each kind of channel expects. */
export function compose(type: ChannelType, notification: FullNotification): object {
  const text = textOf(notification)
  switch (type) {
    case 'SLACK':
      // Escaped as Slack asks, so a name cannot mention the whole channel or hide a link.
      return { text: text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') }
    case 'DISCORD':
      return { content: text, allowed_mentions: { parse: [] } }
    case 'WEBHOOK': {
      const { event, incident } = notification
      return {
        event,
        text,
        incident: incident && {
          id: incident.id,
          service: incident.service,
          error: incident.error,
          statusCode: incident.statusCode,
          startedAt: incident.startedAt,
          resolvedAt: incident.resolvedAt,
        },
      }
    }
  }
}
