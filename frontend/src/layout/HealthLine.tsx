import { Row, Tag } from '@once-ui-system/core'
import { useI18n } from '../i18n/useI18n'
import { useLoad, LIVE_MS } from '../lib/useLoad'
import { getServices, stateOf } from '../features/services/servicesApi'

/** The answer to "is everything fine?", on every page. */
export function HealthLine() {
  const { t } = useI18n()
  const { data, failed } = useLoad(getServices, LIVE_MS)
  if (!data && !failed) return null

  const states = (data ?? []).map(stateOf)
  const down = states.filter((state) => state === 'DOWN').length
  // Old data must not say that everything is fine.
  const unknown = failed || !states.includes('UP')

  return (
    <Row role="status" aria-label={t.health.label} minWidth={0}>
      {down > 0 ? (
        <Tag tone="danger" prefixIcon="warning" label={t.health.down(down)} href="/incidents?state=open" />
      ) : unknown ? (
        <Tag tone="neutral" prefixIcon="hourglass" label={t.health.unknown} />
      ) : (
        <Tag tone="success" prefixIcon="check" label={t.health.up} />
      )}
    </Row>
  )
}
