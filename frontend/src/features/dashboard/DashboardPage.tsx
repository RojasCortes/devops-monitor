import { Column, Grid, Row, SmartLink, StatTile, Text } from '@once-ui-system/core'
import { BarChart, LineChart } from '@once-ui-system/core/data'
import { LoadFailed } from '../../components/LoadFailed'
import { PageHeader } from '../../components/PageHeader'
import { Panel } from '../../components/Panel'
import { RunTag } from '../../components/RunTag'
import { Stale } from '../../components/Stale'
import { useI18n } from '../../i18n/useI18n'
import { formatAgo, formatDay, formatDuration, formatPercent, formatTime } from '../../lib/format'
import { LIVE_MS, useLoad } from '../../lib/useLoad'
import type { Deployment } from '../deployments/deploymentsApi'
import type { Incident } from '../incidents/incidentsApi'
import { IncidentCause, IncidentTag } from '../incidents/IncidentsTable'
import { getDashboard } from './dashboardApi'

export function DashboardPage() {
  const { language, t } = useI18n()
  const { data, loading, failed, reload } = useLoad(getDashboard, LIVE_MS)
  const firstLoad = loading && !data

  if (failed && !data) {
    return (
      <>
        <PageHeader title={t.nav.dashboard} />
        <LoadFailed title={t.dashboard.loadFailed} onRetry={reload} />
      </>
    )
  }

  const total = data ? data.up + data.down + data.other : 0

  return (
    <>
      <PageHeader title={t.nav.dashboard} />
      {failed && <Stale />}
      <Grid fillWidth columns="4" gap="16" m={{ columns: '2' }}>
        <StatTile
          loading={firstLoad}
          label={t.dashboard.available}
          value={data?.up ?? 0}
          hint={t.dashboard.ofServices(total)}
          href="/services"
        />
        <StatTile
          loading={firstLoad}
          label={t.dashboard.down}
          value={data?.down ?? 0}
          hint={data?.other ? t.dashboard.withoutState(data.other) : undefined}
          tone={data?.down ? 'danger' : undefined}
          href="/incidents?state=open"
        />
        <StatTile
          loading={firstLoad}
          label={t.dashboard.uptime}
          value={data?.uptime == null ? '–' : formatPercent(data.uptime, language)}
          hint={t.dashboard.lastDay}
        />
        <StatTile
          loading={firstLoad}
          label={t.dashboard.responseTime}
          value={data?.responseMs == null ? '–' : `${data.responseMs} ms`}
          hint={t.dashboard.lastDay}
        />
      </Grid>

      {data && data.openIncidents.length > 0 && (
        <Panel title={t.dashboard.openIncidents} href="/incidents">
          <Incidents incidents={data.openIncidents} />
        </Panel>
      )}

      <Row fillWidth gap="16" m={{ direction: 'column' }}>
        <Panel flex={1} title={t.dashboard.responseTimes}>
          <LineChart
            height="14rem"
            border={false}
            loading={firstLoad}
            curve="monotone"
            variant="gradient"
            data={(data?.hours ?? []).map(({ at, responseMs }) => ({ time: formatTime(at, language), ms: responseMs ?? undefined }))}
            xKey="time"
            series={{ key: 'ms', label: t.dashboard.responseTime, color: 'brand' }}
            valueFormat={(value) => `${Math.round(value)} ms`}
            legend={{ display: false }}
            aria-label={t.dashboard.responseTimes}
          />
        </Panel>
        <Panel flex={1} title={t.dashboard.failures}>
          <BarChart
            height="14rem"
            variant="flat"
            barWidth="s"
            border={false}
            loading={firstLoad}
            data={(data?.days ?? []).map(({ day, checks, failures }) => ({
              day: formatDay(day, language),
              share: checks === 0 ? 0 : failures / checks,
            }))}
            xKey="day"
            series={{ key: 'share', label: t.dashboard.failed, color: 'red' }}
            valueFormat={(value) => new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 }).format(value)}
            legend={{ display: false }}
            aria-label={t.dashboard.failures}
          />
        </Panel>
      </Row>

      <Grid fillWidth columns="2" gap="16" m={{ columns: '1' }}>
        <Panel
          title={t.dashboard.recentIncidents}
          href="/incidents?state=resolved"
          empty={data?.recentIncidents.length === 0 && t.incidents.empty}
        >
          {data && <Incidents incidents={data.recentIncidents} />}
        </Panel>
        <Panel
          title={t.dashboard.recentDeployments}
          href="/deployments"
          empty={data?.recentDeployments.length === 0 && t.deployments.empty}
        >
          {data?.recentDeployments.map((deployment) => <DeploymentRow key={deployment.id} deployment={deployment} />)}
        </Panel>
      </Grid>
    </>
  )
}

function Incidents({ incidents }: { incidents: Incident[] }) {
  const { language, t } = useI18n()
  return incidents.map((incident) => (
    <Row key={incident.id} fillWidth horizontal="between" vertical="start" gap="8" paddingY="4">
      <Column gap="4" minWidth={0}>
        <Text textVariant="body-strong-s">
          <SmartLink href={`/services/${incident.service.id}`}>{incident.service.name}</SmartLink>
        </Text>
        <IncidentCause incident={incident} />
        <Text textVariant="body-default-xs" onBackground="neutral-medium">
          {incident.resolvedAt
            ? `${formatAgo(incident.startedAt, language)} · ${formatDuration(incident.startedAt, incident.resolvedAt)}`
            : t.dashboard.downFor(formatDuration(incident.startedAt, null))}
        </Text>
      </Column>
      <IncidentTag incident={incident} />
    </Row>
  ))
}

function DeploymentRow({ deployment: { service, version, author, status, startedAt } }: { deployment: Deployment }) {
  const { language } = useI18n()
  return (
    <Row fillWidth horizontal="between" vertical="start" gap="8" paddingY="4">
      <Column gap="4" minWidth={0}>
        <Text textVariant="body-strong-s">
          <SmartLink href={`/services/${service.id}?tab=deployments`}>{service.name}</SmartLink>{' '}
          <Text textVariant="code-default-s">{version}</Text>
        </Text>
        <Text textVariant="body-default-xs" onBackground="neutral-medium">
          {author} · {formatAgo(startedAt, language)}
        </Text>
      </Column>
      <RunTag status={status} />
    </Row>
  )
}
