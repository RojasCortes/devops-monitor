import { Feedback } from '@once-ui-system/core'
import { useI18n } from '../i18n/useI18n'

/** Says that the data on screen could not be refreshed. */
export function Stale() {
  const { t } = useI18n()
  return <Feedback tone="warning" description={t.stale} />
}
