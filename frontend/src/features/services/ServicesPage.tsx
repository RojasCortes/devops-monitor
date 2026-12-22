import { Button, Card, Column, EmptyState, Grid, Heading, Row, Spinner, Text } from '@once-ui-system/core'
import { useNavigate } from 'react-router-dom'
import { LoadFailed } from '../../components/LoadFailed'
import { PageHeader } from '../../components/PageHeader'
import { Stale } from '../../components/Stale'
import { useI18n } from '../../i18n/useI18n'
import { formatPercent } from '../../lib/format'
import { useDialog } from '../../lib/useDialog'
import { LIVE_MS, useLoad } from '../../lib/useLoad'
import { useIsAdmin } from '../auth/useAuth'
import { ServiceDialog } from './ServiceDialog'
import { StateTag, UptimeBars } from './ServiceFacts'
import { getServices, stateOf, type ServiceSummary } from './servicesApi'

// What needs attention comes first.
const order = { DOWN: 0, UNKNOWN: 1, UP: 2, PAUSED: 3 }

export function ServicesPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const isAdmin = useIsAdmin()
  const dialog = useDialog<null>()
  const { data, failed, reload } = useLoad(getServices, LIVE_MS)
  const newButton = isAdmin && <Button prefixIcon="plus" label={t.services.new} onClick={() => dialog.show(null)} />
  const services = data?.toSorted((a, b) => order[stateOf(a)] - order[stateOf(b)])

  return (
    <>
      <PageHeader title={t.nav.services}>{newButton}</PageHeader>
      {failed && data && <Stale />}
      {services ? (
        services.length === 0 ? (
          <EmptyState
            icon="globe"
            title={t.services.empty}
            description={isAdmin ? t.services.emptyHint : undefined}
            action={newButton}
          />
        ) : (
          <Grid fillWidth columns="3" gap="16" m={{ columns: '2' }} s={{ columns: '1' }}>
            {services.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </Grid>
        )
      ) : failed ? (
        <LoadFailed title={t.services.loadFailed} onRetry={reload} />
      ) : (
        <Spinner aria-label={t.loading} />
      )}

      <ServiceDialog
        key={dialog.key}
        open={dialog.open}
        service={null}
        onClose={dialog.close}
        onSaved={({ id }) => navigate(`/services/${id}`)}
      />
    </>
  )
}

function ServiceCard({ service }: { service: ServiceSummary }) {
  const { language, t } = useI18n()
  return (
    <Card href={`/services/${service.id}`} direction="column" fillWidth fillHeight border radius="l" padding="20" gap="16">
      <Column fillWidth gap="8" flex={1}>
        <Row fillWidth horizontal="between" vertical="start" gap="8">
          <Heading as="h2" textVariant="heading-strong-s">
            {service.name}
          </Heading>
          <StateTag service={service} />
        </Row>
        <Text textVariant="body-default-s" onBackground="neutral-medium">
          {service.environment}
          {service.lastResponseMs !== null && ` · ${service.lastResponseMs} ms`}
        </Text>
      </Column>
      <Column fillWidth gap="8">
        <UptimeBars days={service.days} />
        <Row fillWidth horizontal="between">
          <Text textVariant="body-default-xs" onBackground="neutral-medium">
            {t.services.lastDays(service.days.length)}
          </Text>
          <Text textVariant="body-strong-xs">
            {service.uptime === null ? t.services.noChecks : formatPercent(service.uptime, language)}
          </Text>
        </Row>
      </Column>
    </Card>
  )
}
