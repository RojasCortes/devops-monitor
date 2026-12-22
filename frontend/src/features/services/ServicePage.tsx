import {
  Button,
  Column,
  ConfirmButton,
  EmptyState,
  Grid,
  Row,
  SmartLink,
  Spinner,
  StatTile,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Tag,
  Text,
  useToast,
} from '@once-ui-system/core'
import { useCallback, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { LoadFailed } from '../../components/LoadFailed'
import { PageHeader } from '../../components/PageHeader'
import { Panel } from '../../components/Panel'
import { Stale } from '../../components/Stale'
import { useI18n } from '../../i18n/useI18n'
import { isRejected } from '../../lib/api'
import { formatAgo, formatPercent } from '../../lib/format'
import { readProblem } from '../../lib/problem'
import { useDialog } from '../../lib/useDialog'
import { LIVE_MS, useLoad } from '../../lib/useLoad'
import { useIsAdmin } from '../auth/useAuth'
import { DeploymentsTable } from '../deployments/DeploymentsTable'
import { IncidentsTable } from '../incidents/IncidentsTable'
import { PipelineList } from '../pipelines/PipelineList'
import { ResponseTimeChart } from './ResponseTimeChart'
import { ServiceDialog } from './ServiceDialog'
import { StateTag, UptimeBars } from './ServiceFacts'
import { checkService, deleteService, getService, updateService, type Service, type ServiceDetail } from './servicesApi'

const TABS = ['incidents', 'deployments', 'pipelines'] as const
const PERIODS = ['day', 'week', 'month', 'quarter'] as const

export function ServicePage() {
  const { id = '' } = useParams()
  const { t } = useI18n()
  const load = useCallback(
    (signal: AbortSignal) =>
      getService(id, signal).catch((error: unknown) => {
        // The service does not exist: trying again would not help.
        if (isRejected(error)) return null
        throw error
      }),
    [id],
  )
  const { data: service, failed, reload } = useLoad(load, LIVE_MS)

  if (service === undefined) {
    return failed ? <LoadFailed title={t.services.loadFailed} onRetry={reload} /> : <Spinner aria-label={t.loading} />
  }
  if (service === null) {
    return (
      <EmptyState
        icon="globe"
        titleAs="h1"
        title={t.services.notFound}
        action={<Button href="/services" variant="secondary" label={t.services.all} />}
      />
    )
  }
  return <ServiceView key={service.id} service={service} stale={failed} onChanged={reload} />
}

function ServiceView({ service, stale, onChanged }: { service: ServiceDetail; stale: boolean; onChanged: () => void }) {
  const { language, t } = useI18n()
  const isAdmin = useIsAdmin()
  const [params, setParams] = useSearchParams()
  const tabs = TABS.filter((name) => name !== 'pipelines' || service.repository)
  const tab = tabs.find((name) => name === params.get('tab')) ?? 'incidents'

  return (
    <>
      <Column fillWidth gap="8">
        <Text textVariant="body-default-s">
          <SmartLink href="/services" prefixIcon="chevronLeft">
            {t.services.all}
          </SmartLink>
        </Text>
        <PageHeader title={service.name}>{isAdmin && <Actions service={service} onChanged={onChanged} />}</PageHeader>
        <Row gap="8" vertical="center" wrap>
          <StateTag service={service} />
          <Tag size="s" label={service.environment} />
          <Text textVariant="body-default-s" onBackground="neutral-medium">
            {service.lastCheckAt ? t.services.checked(formatAgo(service.lastCheckAt, language)) : t.services.noChecks}
          </Text>
        </Row>
        <Text textVariant="code-default-s" onBackground="neutral-medium" style={{ overflowWrap: 'anywhere' }}>
          {service.url}
        </Text>
        {service.description && (
          <Text textVariant="body-default-m" onBackground="neutral-medium">
            {service.description}
          </Text>
        )}
      </Column>
      {stale && <Stale />}

      <Grid fillWidth columns="4" gap="16" m={{ columns: '2' }}>
        {PERIODS.map((period) => {
          const uptime = service.uptimes[period]
          return (
            <StatTile
              key={period}
              label={t.services.uptimes[period]}
              value={uptime === null ? '–' : formatPercent(uptime, language)}
            />
          )
        })}
      </Grid>
      <Panel title={t.services.responseTime}>
        <ResponseTimeChart service={service} />
      </Panel>
      <Panel title={t.services.lastDays(service.days.length)}>
        <UptimeBars days={service.days} height={40} />
        <Text textVariant="body-default-xs" onBackground="neutral-medium">
          {t.services.barsHint}
        </Text>
      </Panel>

      <Tabs value={tab} onValueChange={(next) => setParams(next === 'incidents' ? {} : { tab: next })} fillWidth gap="24">
        <TabList>
          {tabs.map((name) => (
            <Tab key={name} value={name}>
              {t.nav[name]}
            </Tab>
          ))}
        </TabList>
        <TabPanel value="incidents" fillWidth>
          {/* A change of state opens or closes an incident, so it is loaded again. */}
          {tab === 'incidents' && <IncidentsTable key={service.status} serviceId={service.id} />}
        </TabPanel>
        <TabPanel value="deployments" fillWidth>
          {tab === 'deployments' && <DeploymentsTable serviceId={service.id} />}
        </TabPanel>
        {service.repository && (
          <TabPanel value="pipelines" fillWidth>
            {tab === 'pipelines' && <PipelineList repository={service.repository} />}
          </TabPanel>
        )}
      </Tabs>
    </>
  )
}

function Actions({ service, onChanged }: { service: Service; onChanged: () => void }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { addToast } = useToast()
  const dialog = useDialog<Service>()
  const [running, setRunning] = useState<'check' | 'pause' | 'delete' | null>(null)

  async function run(name: typeof running, action: () => Promise<void>) {
    setRunning(name)
    try {
      await action()
    } catch (error) {
      addToast({ tone: 'danger', children: readProblem(error, t).message })
    } finally {
      setRunning(null)
    }
  }

  const check = () =>
    run('check', async () => {
      const { ok, responseMs, error, statusCode } = await checkService(service.id)
      addToast(
        ok
          ? { tone: 'success', children: t.services.checkPassed(responseMs) }
          : { tone: 'danger', children: t.errors[error!](statusCode) },
      )
      onChanged()
    })
  const pause = () =>
    run('pause', async () => {
      await updateService(service.id, { enabled: !service.enabled })
      addToast({ tone: 'success', children: service.enabled ? t.services.wasPaused : t.services.wasResumed })
      onChanged()
    })
  const remove = () =>
    run('delete', async () => {
      await deleteService(service.id)
      addToast({ tone: 'success', children: t.services.deleted(service.name) })
      navigate('/services')
    })
  const button = { size: 's', variant: 'secondary' } as const

  return (
    <Row gap="8" wrap>
      {service.enabled && (
        <Button {...button} prefixIcon="refresh" loading={running === 'check'} label={t.services.checkNow} onClick={() => void check()} />
      )}
      <Button
        {...button}
        prefixIcon={service.enabled ? 'pause' : 'play'}
        loading={running === 'pause'}
        label={service.enabled ? t.services.pause : t.services.resume}
        onClick={() => void pause()}
      />
      <Button {...button} prefixIcon="edit" label={t.edit} onClick={() => dialog.show(service)} />
      <ConfirmButton
        {...button}
        prefixIcon="trash"
        loading={running === 'delete'}
        label={t.delete}
        onConfirm={() => void remove()}
      />
      <ServiceDialog
        key={dialog.key}
        open={dialog.open}
        service={dialog.item}
        onClose={dialog.close}
        onSaved={(saved) => {
          addToast({ tone: 'success', children: t.saved(saved.name) })
          dialog.close()
          onChanged()
        }}
      />
    </Row>
  )
}
