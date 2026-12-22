import { Button, EmptyState } from '@once-ui-system/core'
import { useI18n } from '../i18n/useI18n'

export function LoadFailed({ title, onRetry }: { title: string; onRetry: () => void }) {
  const { t } = useI18n()
  return (
    <EmptyState
      kind="error"
      title={title}
      action={<Button variant="secondary" label={t.tryAgain} onClick={onRetry} />}
    />
  )
}
