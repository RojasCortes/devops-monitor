import {
  Button,
  Column,
  ConfirmButton,
  Dialog,
  EmptyState,
  Feedback,
  Heading,
  Input,
  Row,
  Select,
  SmartLink,
  Table,
  Tag,
  Text,
  useToast,
  type TableColumn,
} from '@once-ui-system/core'
import { useCallback, useRef, useState, type FormEvent } from 'react'
import { LoadFailed } from '../../components/LoadFailed'
import { PageHeader } from '../../components/PageHeader'
import SquishSwitch from '../../components/reactbits/SquishSwitch'
import { useI18n } from '../../i18n/useI18n'
import { formatDateTime } from '../../lib/format'
import { readProblem } from '../../lib/problem'
import { useDialog } from '../../lib/useDialog'
import { PAGE_SIZE, useLastPage, useListParams } from '../../lib/useListParams'
import { LIVE_MS, useLoad } from '../../lib/useLoad'
import { useIsAdmin } from '../auth/useAuth'
import {
  channelTypes,
  createChannel,
  deleteChannel,
  getChannels,
  getNotifications,
  setChannelEnabled,
  testChannel,
  type Channel,
  type ChannelType,
  type Notification,
} from './alertsApi'

export function AlertsPage() {
  const { t } = useI18n()
  const isAdmin = useIsAdmin()
  const { addToast } = useToast()
  const dialog = useDialog<null>()
  const channels = useLoad(getChannels)
  const list = useListParams()
  const { page } = list
  const history = useLoad(
    useCallback((signal: AbortSignal) => getNotifications({ page: page - 1, size: PAGE_SIZE }, signal), [page]),
    LIVE_MS,
  )
  useLastPage(list, history)
  const newButton = isAdmin && <Button prefixIcon="plus" label={t.alerts.new} onClick={() => dialog.show(null)} />

  function refresh() {
    channels.reload()
    history.reload()
  }

  return (
    <>
      <PageHeader title={t.nav.alerts}>{newButton}</PageHeader>
      <Text textVariant="body-default-m" onBackground="neutral-medium">
        {t.alerts.description}
      </Text>
      {channels.failed ? (
        <LoadFailed title={t.alerts.loadFailed} onRetry={refresh} />
      ) : (
        <Channels channels={channels.data} loading={channels.loading} canManage={isAdmin} onChanged={refresh} />
      )}
      <Heading as="h2" textVariant="heading-strong-m">
        {t.alerts.history}
      </Heading>
      {history.failed && !history.data ? (
        <LoadFailed title={t.alerts.loadFailed} onRetry={refresh} />
      ) : (
        <History
          rows={history.data?.items}
          loading={history.loading}
          page={page}
          count={history.data?.totalItems ?? 0}
          onPageChange={(next) => list.setPage(next)}
        />
      )}
      {dialog.open && (
        <ChannelDialog
          onClose={dialog.close}
          onSaved={(name) => {
            addToast({ tone: 'success', children: t.saved(name) })
            dialog.close()
            refresh()
          }}
        />
      )}
    </>
  )
}

function Channels({ channels, loading, canManage, onChanged }: {
  channels?: Channel[]
  loading: boolean
  canManage: boolean
  onChanged: () => void
}) {
  const { t } = useI18n()
  const { addToast } = useToast()
  // Dragging the switch back and forth reports several changes; only the first one counts.
  const pending = useRef(new Set<number>())
  const [testing, setTesting] = useState<number | null>(null)

  async function run(id: number, action: () => Promise<{ ok: boolean; message: string }>) {
    if (pending.current.has(id)) return
    pending.current.add(id)
    try {
      const { ok, message } = await action()
      addToast({ tone: ok ? 'success' : 'danger', children: message })
    } catch (error) {
      addToast({ tone: 'danger', children: readProblem(error, t).message })
    } finally {
      pending.current.delete(id)
      setTesting(null)
      onChanged()
    }
  }

  const columns: TableColumn<Channel>[] = [
    { key: 'name', header: t.alerts.name, phone: 'title' },
    { key: 'type', header: t.alerts.type, phone: 'meta', cell: ({ type }) => t.alerts.types[type] },
    { key: 'url', header: t.alerts.url, phone: 'subtitle', cell: ({ url }) => <Text textVariant="code-default-s">{url}</Text> },
    {
      key: 'enabled',
      header: t.alerts.enabled,
      phone: 'trailing',
      cell: ({ id, name, enabled }) =>
        canManage ? (
          <SquishSwitch
            checked={enabled}
            onChange={(next) =>
              void run(id, async () => {
                await setChannelEnabled(id, next)
                return { ok: true, message: t.saved(name) }
              })
            }
            ariaLabel={t.alerts.enabledOf(name)}
            width={40}
            height={22}
            trackColor="var(--neutral-solid-medium)"
            trackOnColor="var(--brand-solid-strong)"
            thumbColor="var(--static-white)"
            thumbOnColor="var(--static-white)"
          />
        ) : enabled ? (
          t.yes
        ) : (
          t.no
        ),
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: t.actions,
            phone: 'subtitle',
            cell: ({ id, name }: Channel) => (
              <Row gap="8">
                <Button
                  size="s"
                  variant="secondary"
                  prefixIcon="send"
                  loading={testing === id}
                  label={t.alerts.test}
                  onClick={() => {
                    setTesting(id)
                    void run(id, async () => {
                      const { status, error } = await testChannel(id)
                      return { ok: status === 'SENT', message: status === 'SENT' ? t.alerts.tested : t.alerts.testFailed(error ?? '') }
                    })
                  }}
                />
                <ConfirmButton
                  size="s"
                  variant="secondary"
                  prefixIcon="trash"
                  label={t.delete}
                  onConfirm={() =>
                    void run(id, async () => {
                      await deleteChannel(id)
                      return { ok: true, message: t.alerts.deleted(name) }
                    })
                  }
                />
              </Row>
            ),
          } satisfies TableColumn<Channel>,
        ]
      : []),
  ]

  return (
    <Table
      aria-label={t.alerts.channels}
      columns={columns}
      rows={channels ?? []}
      getRowId={({ id }) => String(id)}
      getRowLabel={({ name }) => name}
      loading={loading}
      keepRowsWhileLoading={channels !== undefined}
      emptyState={<EmptyState size="s" icon="bell" title={t.alerts.noChannels} />}
    />
  )
}

const tones = { PENDING: 'warning', SENT: 'success', FAILED: 'danger' } as const

function History({ rows, loading, page, count, onPageChange }: {
  rows?: Notification[]
  loading: boolean
  page: number
  count: number
  onPageChange: (page: number) => void
}) {
  const { language, t } = useI18n()
  const columns: TableColumn<Notification>[] = [
    {
      key: 'event',
      header: t.alerts.event,
      phone: 'title',
      cell: ({ event, service }) => (
        <Text textVariant="body-strong-s">
          {service && (
            <>
              <SmartLink href={`/services/${service.id}`}>{service.name}</SmartLink>:{' '}
            </>
          )}
          {t.alerts.events[event]}
        </Text>
      ),
    },
    { key: 'channel', header: t.alerts.channel, phone: 'meta' },
    { key: 'createdAt', header: t.deployments.date, phone: 'meta', cell: ({ createdAt }) => formatDateTime(createdAt, language) },
    {
      key: 'status',
      header: t.deployments.result,
      phone: 'trailing',
      cell: ({ status, error, attempts }) => (
        <Column gap="4">
          <Tag size="s" tone={tones[status]} label={t.alerts.statuses[status]} />
          {error && (
            <Text textVariant="body-default-xs" onBackground="neutral-medium">
              {error} ({t.alerts.attempts(attempts)})
            </Text>
          )}
        </Column>
      ),
    },
  ]
  return (
    <Table
      aria-label={t.alerts.history}
      columns={columns}
      rows={rows ?? []}
      getRowId={({ id }) => String(id)}
      loading={loading}
      keepRowsWhileLoading={rows !== undefined}
      paginated={count > PAGE_SIZE}
      page={page}
      perPage={PAGE_SIZE}
      count={count}
      onPageChange={onPageChange}
      emptyState={<EmptyState size="s" icon="bell" title={t.alerts.noHistory} />}
    />
  )
}

function ChannelDialog({ onClose, onSaved }: { onClose: () => void; onSaved: (name: string) => void }) {
  const { t } = useI18n()
  const [type, setType] = useState<ChannelType>('SLACK')
  const [problem, setProblem] = useState<ReturnType<typeof readProblem> | null>(null)
  const [saving, setSaving] = useState(false)
  const errors = problem?.fields ?? {}

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name'))
    setSaving(true)
    setProblem(null)
    try {
      await createChannel({ name, type, url: String(form.get('url')) })
      onSaved(name)
    } catch (error) {
      setProblem(readProblem(error, t))
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      closeOnClickaway={false}
      closeLabel={t.close}
      title={t.alerts.new}
      footer={
        <>
          <Button variant="secondary" label={t.cancel} onClick={onClose} />
          <Button type="submit" form="channel-form" loading={saving} label={t.save} />
        </>
      }
    >
      <Column as="form" id="channel-form" onSubmit={handleSubmit} fillWidth gap="16">
        {problem && Object.keys(errors).length === 0 && <Feedback tone="danger" description={problem.message} />}
        <Select
          id="channel-type"
          label={t.alerts.type}
          options={channelTypes.map((value) => ({ value, label: t.alerts.types[value] }))}
          value={type}
          onValueChange={(value) => setType(value as ChannelType)}
        />
        <Input id="channel-name" name="name" label={t.alerts.name} required maxLength={80} error={Boolean(errors.name)} errorMessage={errors.name} />
        <Input
          id="channel-url"
          name="url"
          type="url"
          label={t.alerts.url}
          description={t.alerts.urlHints[type]}
          required
          maxLength={500}
          autoComplete="off"
          error={Boolean(errors.url)}
          errorMessage={errors.url}
        />
      </Column>
    </Dialog>
  )
}
