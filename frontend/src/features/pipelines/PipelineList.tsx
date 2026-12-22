import { Column, EmptyState, Heading, Pagination, Row, SmartLink, Spinner, Tag, Text } from '@once-ui-system/core'
import { useCallback } from 'react'
import { LoadFailed } from '../../components/LoadFailed'
import StatusMark, { type StatusMarkStatus } from '../../components/reactbits/StatusMark'
import type { RunStatus } from '../../components/RunTag'
import { RunTag } from '../../components/RunTag'
import { Stale } from '../../components/Stale'
import { useI18n } from '../../i18n/useI18n'
import { formatAgo, formatDuration } from '../../lib/format'
import { PAGE_SIZE, useLastPage, useListParams } from '../../lib/useListParams'
import { LIVE_MS, useLoad } from '../../lib/useLoad'
import { getPipelines, type Pipeline, type Stage } from './pipelinesApi'

const marks: Record<RunStatus, StatusMarkStatus> = {
  QUEUED: 'pending',
  RUNNING: 'running',
  SUCCEEDED: 'done',
  FAILED: 'failed',
  CANCELED: 'cancelled',
}

/** Runs of a repository, or of all of them. The page lives in the URL. */
export function PipelineList({ repository, status }: { repository?: string; status?: string }) {
  const { t } = useI18n()
  const list = useListParams()
  const { page } = list
  const pipelines = useLoad(
    useCallback(
      (signal: AbortSignal) => getPipelines({ repository, status, page: page - 1, size: PAGE_SIZE }, signal),
      [repository, status, page],
    ),
    LIVE_MS,
  )
  useLastPage(list, pipelines)
  const { data, failed, reload } = pipelines

  if (!data) return failed ? <LoadFailed title={t.pipelines.loadFailed} onRetry={reload} /> : <Spinner aria-label={t.loading} />
  if (data.items.length === 0) {
    return <EmptyState size="s" icon="layers" title={t.pipelines.empty} description={t.pipelines.emptyHint} />
  }
  return (
    <Column fillWidth gap="12">
      {failed && <Stale />}
      {data.items.map((pipeline) => (
        <PipelineCard key={pipeline.id} pipeline={pipeline} />
      ))}
      {data.totalPages > 1 && (
        <Row fillWidth horizontal="center">
          <Pagination count={data.totalPages} page={page} onPageChange={(next) => list.setPage(next)} />
        </Row>
      )}
    </Column>
  )
}

function PipelineCard({ pipeline }: { pipeline: Pipeline }) {
  const { language, t } = useI18n()
  const { repository, name, branch, commit, title, author, url, status, startedAt, finishedAt, stages } = pipeline
  const heading = title || name
  return (
    <Column as="article" fillWidth border radius="l" padding="16" gap="16">
      <Row fillWidth horizontal="between" vertical="start" gap="8">
        <Column gap="4" minWidth={0}>
          <Heading as="h2" textVariant="heading-strong-s">
            {url ? <SmartLink href={url}>{heading}</SmartLink> : heading}
          </Heading>
          <Row gap="8" vertical="center" wrap>
            <Text textVariant="body-default-s" onBackground="neutral-medium">
              {[repository, author, formatAgo(startedAt, language), formatDuration(startedAt, finishedAt)].filter(Boolean).join(' · ')}
            </Text>
            <Tag size="s" label={branch} />
            <Text textVariant="code-default-xs" onBackground="neutral-medium">
              {commit.slice(0, 7)}
            </Text>
          </Row>
        </Column>
        <RunTag status={status} />
      </Row>
      {stages.length > 0 && (
        <Row as="ol" aria-label={t.pipelines.stages} fillWidth gap="8" wrap margin="0" padding="0" style={{ listStyle: 'none' }}>
          {stages.map((stage, i) => (
            <StageStep key={i} stage={stage} />
          ))}
        </Row>
      )}
    </Column>
  )
}

function StageStep({ stage: { name, status, startedAt, finishedAt } }: { stage: Stage }) {
  const { t } = useI18n()
  return (
    <Column as="li" flex={1} minWidth="160" gap="4" paddingX="12" paddingY="8" radius="m" background="neutral-alpha-weak">
      <StatusMark
        status={marks[status]}
        label={name}
        strike={false}
        size={18}
        fontSize={14}
        color="var(--info-on-background-medium)"
        doneColor="var(--success-on-background-medium)"
        errorColor="var(--danger-on-background-medium)"
      />
      <Text textVariant="body-default-xs" onBackground="neutral-medium">
        {t.runs[status]}
        {startedAt && ` · ${formatDuration(startedAt, finishedAt)}`}
      </Text>
    </Column>
  )
}
