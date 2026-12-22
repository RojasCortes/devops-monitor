import { Tag } from '@once-ui-system/core'
import { useI18n } from '../i18n/useI18n'

export type RunStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED'

const tones = { QUEUED: 'neutral', RUNNING: 'info', SUCCEEDED: 'success', FAILED: 'danger', CANCELED: 'neutral' } as const

/** State of a pipeline or a deployment. */
export function RunTag({ status }: { status: RunStatus }) {
  const { t } = useI18n()
  return <Tag size="s" tone={tones[status]} label={t.runs[status]} />
}
