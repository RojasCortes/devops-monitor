import { Row, SegmentedControl } from '@once-ui-system/core'
import { PageHeader } from '../../components/PageHeader'
import { useI18n } from '../../i18n/useI18n'
import { useListParams } from '../../lib/useListParams'
import { PipelineList } from './PipelineList'

const filters = ['ALL', 'RUNNING', 'SUCCEEDED', 'FAILED'] as const

export function PipelinesPage() {
  const { t } = useI18n()
  const { params, updateParams } = useListParams()
  const status = filters.find((name) => name === params.get('status')) ?? 'ALL'
  return (
    <>
      <PageHeader title={t.nav.pipelines}>
        <Row fitWidth maxWidth="100%">
          <SegmentedControl
            aria-label={t.deployments.result}
            semantics="radio"
            buttons={filters.map((value) => ({ value, label: value === 'ALL' ? t.incidents.filters.all : t.runs[value] }))}
            value={status}
            onValueChange={(value) => updateParams({ status: value === 'ALL' ? '' : value })}
          />
        </Row>
      </PageHeader>
      <PipelineList status={status === 'ALL' ? undefined : status} />
    </>
  )
}
