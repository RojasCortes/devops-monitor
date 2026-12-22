import { Button, Column, EmptyState, Spinner, Text } from '@once-ui-system/core'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useI18n } from '../../i18n/useI18n'
import { useSlow } from '../../lib/useSlow'
import { useAuth } from './useAuth'

export function RequireAuth() {
  const { state, retry } = useAuth()
  const { t } = useI18n()
  const slow = useSlow(state.status === 'loading')
  const location = useLocation()

  switch (state.status) {
    case 'loading':
      return (
        <Column fillWidth height="100dvh" center gap="16" padding="16">
          <Spinner size="l" aria-label={t.loading} />
          {slow && (
            <Text align="center" role="status">
              {t.serverWaking}
            </Text>
          )}
        </Column>
      )
    case 'unreachable':
      return (
        <Column as="main" fillWidth height="100dvh" center padding="16">
          <EmptyState
            kind="offline"
            title={t.unreachable.title}
            titleAs="h1"
            description={t.unreachable.description}
            action={<Button onClick={retry} label={t.tryAgain} />}
          />
        </Column>
      )
    case 'signedOut':
      return <Navigate to="/login" replace state={{ from: location }} />
    case 'signedIn':
      return <Outlet />
  }
}
