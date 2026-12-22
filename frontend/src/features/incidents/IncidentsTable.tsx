import {
  Button,
  Column,
  Dialog,
  EmptyState,
  Row,
  SmartLink,
  Table,
  Tag,
  Text,
  Textarea,
  useToast,
  type TableColumn,
} from '@once-ui-system/core'
import { useCallback, useState, type FormEvent } from 'react'
import { LoadFailed } from '../../components/LoadFailed'
import { Stale } from '../../components/Stale'
import { useI18n } from '../../i18n/useI18n'
import { formatDateTime, formatDuration } from '../../lib/format'
import { readProblem } from '../../lib/problem'
import { useDialog } from '../../lib/useDialog'
import { PAGE_SIZE, useLastPage, useListParams } from '../../lib/useListParams'
import { LIVE_MS, useLoad } from '../../lib/useLoad'
import { useIsAdmin } from '../auth/useAuth'
import { getIncidents, saveNote, type Incident } from './incidentsApi'

export function IncidentTag({ incident }: { incident: Incident }) {
  const { t } = useI18n()
  return incident.resolvedAt ? (
    <Tag size="s" tone="success" prefixIcon="check" label={t.incidents.resolved} />
  ) : (
    <Tag size="s" tone="danger" prefixIcon="warning" label={t.incidents.open} />
  )
}

/** Why it failed, and the deployment that came just before, if any. */
export function IncidentCause({ incident: { error, statusCode, deploymentBefore, startedAt } }: { incident: Incident }) {
  const { t } = useI18n()
  return (
    <Column gap="4">
      <Text textVariant="body-default-s">{t.errors[error](statusCode)}</Text>
      {deploymentBefore && (
        <Text textVariant="body-default-s" onBackground="warning-medium">
          {t.incidents.afterDeployment(deploymentBefore.version, formatDuration(deploymentBefore.at, startedAt))}
        </Text>
      )}
    </Column>
  )
}

/** Incidents of a service, or of all of them. The page lives in the URL. */
export function IncidentsTable({ serviceId, state }: { serviceId?: number; state?: string }) {
  const { language, t } = useI18n()
  const isAdmin = useIsAdmin()
  const dialog = useDialog<Incident>()
  const list = useListParams()
  const { page } = list
  const incidents = useLoad(
    useCallback(
      (signal: AbortSignal) => getIncidents({ serviceId, state, page: page - 1, size: PAGE_SIZE }, signal),
      [serviceId, state, page],
    ),
    LIVE_MS,
  )
  useLastPage(list, incidents)
  const { data, loading, failed, reload } = incidents

  const columns: TableColumn<Incident>[] = [
    ...(serviceId === undefined
      ? [
          {
            key: 'service',
            header: t.incidents.service,
            phone: 'title',
            cell: ({ service }: Incident) => (
              <Text textVariant="body-strong-s">
                <SmartLink href={`/services/${service.id}`}>{service.name}</SmartLink>
              </Text>
            ),
          } satisfies TableColumn<Incident>,
        ]
      : []),
    {
      key: 'cause',
      header: t.incidents.cause,
      phone: serviceId === undefined ? 'subtitle' : 'title',
      cell: (incident) => (
        <Column gap="4" style={{ maxWidth: '24rem', whiteSpace: 'normal' }}>
          <IncidentCause incident={incident} />
          {incident.note && (
            <Text textVariant="body-default-s" onBackground="neutral-medium" style={{ overflowWrap: 'anywhere' }}>
              {incident.note}
            </Text>
          )}
        </Column>
      ),
    },
    {
      key: 'startedAt',
      header: t.incidents.started,
      phone: 'meta',
      cell: ({ startedAt }) => formatDateTime(startedAt, language),
    },
    {
      key: 'duration',
      header: t.incidents.duration,
      phone: 'meta',
      cell: ({ startedAt, resolvedAt }) => formatDuration(startedAt, resolvedAt),
    },
    { key: 'state', header: t.incidents.state, phone: 'trailing', cell: (incident) => <IncidentTag incident={incident} /> },
  ]

  if (failed && !data) return <LoadFailed title={t.incidents.loadFailed} onRetry={reload} />
  return (
    <Column fillWidth gap="16">
      {failed && <Stale />}
      <Table
        aria-label={t.nav.incidents}
        columns={columns}
        rows={data?.items ?? []}
        getRowId={({ id }) => String(id)}
        getRowLabel={({ service }) => service.name}
        actions={isAdmin ? [{ icon: 'edit', label: t.incidents.writeNote, onClick: (incident) => dialog.show(incident) }] : undefined}
        loading={loading}
        keepRowsWhileLoading={data !== undefined}
        paginated={(data?.totalPages ?? 0) > 1}
        page={page}
        perPage={PAGE_SIZE}
        count={data?.totalItems ?? 0}
        onPageChange={(next) => list.setPage(next)}
        emptyState={<EmptyState size="s" icon="checkCircle" title={t.incidents.empty} />}
      />
      {dialog.item && (
        <NoteDialog
          key={dialog.key}
          open={dialog.open}
          incident={dialog.item}
          onClose={dialog.close}
          onSaved={() => {
            dialog.close()
            reload()
          }}
        />
      )}
    </Column>
  )
}

function NoteDialog({ open, incident, onClose, onSaved }: {
  open: boolean
  incident: Incident
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useI18n()
  const { addToast } = useToast()
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const note = String(new FormData(event.currentTarget).get('note'))
    setSaving(true)
    try {
      await saveNote(incident.id, note)
      addToast({ tone: 'success', children: t.incidents.noteSaved })
      onSaved()
    } catch (error) {
      addToast({ tone: 'danger', children: readProblem(error, t).message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      closeOnClickaway={false}
      closeLabel={t.close}
      title={incident.service.name}
      footer={
        <>
          <Button variant="secondary" label={t.cancel} onClick={onClose} />
          <Button type="submit" form="note-form" loading={saving} label={t.save} />
        </>
      }
    >
      <Row as="form" id="note-form" onSubmit={handleSubmit} fillWidth>
        <Textarea
          id="note"
          name="note"
          label={t.incidents.note}
          lines={{ min: 4, max: 10 }}
          maxLength={1000}
          defaultValue={incident.note}
        />
      </Row>
    </Dialog>
  )
}
