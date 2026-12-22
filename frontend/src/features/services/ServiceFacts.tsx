import { Row, Tag } from '@once-ui-system/core'
import { useI18n } from '../../i18n/useI18n'
import { formatDay, formatPercent } from '../../lib/format'
import { stateOf, type Day, type Service } from './servicesApi'

const tones = { UP: 'success', DOWN: 'danger', UNKNOWN: 'neutral', PAUSED: 'neutral' } as const
const icons = { UP: 'check', DOWN: 'warning', UNKNOWN: 'hourglass', PAUSED: 'pause' } as const

export function StateTag({ service }: { service: Pick<Service, 'enabled' | 'status'> }) {
  const { t } = useI18n()
  const state = stateOf(service)
  return <Tag size="s" tone={tones[state]} prefixIcon={icons[state]} label={t.services.states[state]} />
}

/** From the share of failed checks. The heights differ too, so it can be read without colour. */
function barOf({ checks, failures }: Day) {
  if (checks === 0) return { color: 'var(--neutral-alpha-medium)', height: '25%' }
  if (failures === 0) return { color: 'var(--success-solid-strong)', height: '100%' }
  return failures / checks < 0.05
    ? { color: 'var(--warning-solid-strong)', height: '75%' }
    : { color: 'var(--danger-solid-strong)', height: '50%' }
}

/** One bar per day, the latest on the right. */
export function UptimeBars({ days, height = 24 }: { days: Day[]; height?: number }) {
  const { language, t } = useI18n()
  const withFailures = days.filter(({ failures }) => failures > 0).length
  return (
    <Row fillWidth gap="2" vertical="end" role="img" aria-label={t.services.daysSummary(days.length, withFailures)} style={{ height }}>
      {days.map((day) => {
        const { color, height: share } = barOf(day)
        const { checks, failures } = day
        const uptime = checks === 0 ? t.services.noChecks : formatPercent((checks - failures) / checks, language)
        return (
          <span
            key={day.day}
            title={`${formatDay(day.day, language)}: ${uptime}`}
            style={{ flex: 1, height: share, borderRadius: 2, background: color }}
          />
        )
      })}
    </Row>
  )
}
