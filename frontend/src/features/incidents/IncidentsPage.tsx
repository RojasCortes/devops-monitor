import { Row, SegmentedControl } from '@once-ui-system/core'
import { PageHeader } from '../../components/PageHeader'
import { useI18n } from '../../i18n/useI18n'
import { useListParams } from '../../lib/useListParams'
import { IncidentsTable } from './IncidentsTable'

const states = ['all', 'open', 'resolved'] as const

export function IncidentsPage() {
  const { t } = useI18n()
  const { params, updateParams } = useListParams()
  const state = states.find((name) => name === params.get('state')) ?? 'all'
  return (
    <>
      <PageHeader title={t.nav.incidents}>
        <Row fitWidth>
          <SegmentedControl
            aria-label={t.incidents.state}
            semantics="radio"
            buttons={states.map((value) => ({ value, label: t.incidents.filters[value] }))}
            value={state}
            onValueChange={(value) => updateParams({ state: value === 'all' ? '' : value })}
          />
        </Row>
      </PageHeader>
      <IncidentsTable state={state === 'all' ? undefined : state} />
    </>
  )
}
