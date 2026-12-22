import { Column, EmptyState, SmartLink, Table, Text, type TableColumn } from '@once-ui-system/core'
import { useCallback } from 'react'
import { LoadFailed } from '../../components/LoadFailed'
import { RunTag } from '../../components/RunTag'
import { Stale } from '../../components/Stale'
import { useI18n } from '../../i18n/useI18n'
import { formatDateTime, formatDuration } from '../../lib/format'
import { PAGE_SIZE, useLastPage, useListParams } from '../../lib/useListParams'
import { LIVE_MS, useLoad } from '../../lib/useLoad'
import { getDeployments, type Deployment } from './deploymentsApi'

/** Deployments of a service, or of all of them. The page lives in the URL. */
export function DeploymentsTable({ serviceId }: { serviceId?: number }) {
  const { language, t } = useI18n()
  const list = useListParams()
  const { page } = list
  const deployments = useLoad(
    useCallback(
      (signal: AbortSignal) => getDeployments({ serviceId, page: page - 1, size: PAGE_SIZE }, signal),
      [serviceId, page],
    ),
    LIVE_MS,
  )
  useLastPage(list, deployments)
  const { data, loading, failed, reload } = deployments

  const columns: TableColumn<Deployment>[] = [
    {
      key: 'version',
      header: t.deployments.version,
      phone: 'title',
      cell: ({ version, url }) => (
        <Text textVariant="code-default-s">{url ? <SmartLink href={url}>{version}</SmartLink> : version}</Text>
      ),
    },
    ...(serviceId === undefined
      ? [
          {
            key: 'service',
            header: t.incidents.service,
            phone: 'subtitle',
            cell: ({ service }: Deployment) => <SmartLink href={`/services/${service.id}`}>{service.name}</SmartLink>,
          } satisfies TableColumn<Deployment>,
          { key: 'environment', header: t.services.fields.environment, phone: 'meta', cell: ({ service }: Deployment) => service.environment } satisfies TableColumn<Deployment>,
        ]
      : []),
    { key: 'author', header: t.deployments.author, phone: 'meta' },
    { key: 'startedAt', header: t.deployments.date, phone: 'meta', cell: ({ startedAt }) => formatDateTime(startedAt, language) },
    {
      key: 'duration',
      header: t.incidents.duration,
      phone: 'hide',
      // Recorded by hand, so nobody knows how long it took.
      cell: ({ startedAt, finishedAt }) => (startedAt === finishedAt ? '–' : formatDuration(startedAt, finishedAt)),
    },
    { key: 'status', header: t.deployments.result, phone: 'trailing', cell: ({ status }) => <RunTag status={status} /> },
  ]

  if (failed && !data) return <LoadFailed title={t.deployments.loadFailed} onRetry={reload} />
  return (
    <Column fillWidth gap="16">
      {failed && <Stale />}
      <Table
        aria-label={t.nav.deployments}
        columns={columns}
        rows={data?.items ?? []}
        getRowId={({ id }) => String(id)}
        getRowLabel={({ version }) => version}
        loading={loading}
        keepRowsWhileLoading={data !== undefined}
        paginated={(data?.totalPages ?? 0) > 1}
        page={page}
        perPage={PAGE_SIZE}
        count={data?.totalItems ?? 0}
        onPageChange={(next) => list.setPage(next)}
        emptyState={<EmptyState size="s" icon="rocket" title={t.deployments.empty} description={t.deployments.emptyHint} />}
      />
    </Column>
  )
}
