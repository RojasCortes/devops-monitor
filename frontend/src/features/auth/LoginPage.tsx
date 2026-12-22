import { Background, Button, Column, Feedback, Heading, IconButton, Input, Logo, Row, Text } from '@once-ui-system/core'
import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useLocation, type Location } from 'react-router-dom'
import { LanguageSwitcher } from '../../i18n/LanguageSwitcher'
import { useI18n } from '../../i18n/useI18n'
import { isRejected, isTooManyAttempts } from '../../lib/api'
import { useSlow } from '../../lib/useSlow'
import { getHealth } from './getHealth'
import { useAuth } from './useAuth'

// Public on purpose: set only where visitors are meant to try the app.
const demoPassword: string | undefined = import.meta.env.VITE_DEMO_PASSWORD
const demoAccounts = [
  { email: 'demo@example.com', role: 'ADMIN' },
  { email: 'maria@example.com', role: 'VIEWER' },
] as const

export function LoginPage() {
  const { state, signIn } = useAuth()
  const { t } = useI18n()
  const location = useLocation()
  const [error, setError] = useState<'rejected' | 'tooMany' | 'unavailable' | null>(null)
  const [passwordShown, setPasswordShown] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const slow = useSlow(submitting)

  // The demo's free server may be asleep. Start waking it while the person reads the page.
  useEffect(() => {
    if (demoPassword) getHealth().catch(() => {})
  }, [])

  if (state.status === 'signedIn' || state.status === 'loading') {
    const from = (location.state as { from?: Location } | null)?.from
    return <Navigate to={from ?? '/'} replace />
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void submit(String(form.get('email')), String(form.get('password')))
  }

  async function submit(email: string, password: string) {
    setError(null)
    setSubmitting(true)
    try {
      await signIn(email, password)
    } catch (e) {
      setError(isTooManyAttempts(e) ? 'tooMany' : isRejected(e) ? 'rejected' : 'unavailable')
    } finally {
      setSubmitting(false)
    }
  }

  const expired = state.status === 'signedOut' && state.expired

  return (
    <Column as="main" fillWidth minHeight="100dvh" center padding="16" position="relative">
      <Background position="absolute" fill grid={{ display: true, width: '3rem', height: '3rem', color: 'neutral-alpha-weak' }} />
      <Column
        as="form"
        onSubmit={handleSubmit}
        width="24rem"
        maxWidth="100%"
        background="surface"
        border
        borderTop="brand-strong"
        position="relative"
        padding="32"
        gap="24"
      >
        <Column gap="16">
          <Row fillWidth horizontal="between" vertical="center" gap="8" wrap>
            <Logo text="DevOps Monitor" icon="/favicon.svg" size="s" />
            <LanguageSwitcher />
          </Row>
          <Text variant="body-default-m" onBackground="neutral-medium">
            {t.login.tagline}
          </Text>
          <Heading as="h1" textVariant="heading-strong-m">
            {t.login.title}
          </Heading>
        </Column>
        {expired && !error && (
          <Feedback tone="info" description={t.login.expired} />
        )}
        {slow && <Feedback tone="info" description={t.serverWaking} />}
        {error && <Feedback tone="danger" description={t.login[error]} />}
        <Column gap="12">
          <Input id="email" name="email" type="email" label={t.login.email} autoComplete="username" required maxLength={254} />
          <Input
            id="password"
            name="password"
            type={passwordShown ? 'text' : 'password'}
            // Once UI's own show button is only in English.
            reveal={false}
            suffix={
              <IconButton
                type="button"
                variant="ghost"
                size="s"
                icon={passwordShown ? 'eyeOff' : 'eye'}
                aria-label={passwordShown ? t.login.hidePassword : t.login.showPassword}
                onClick={() => setPasswordShown((shown) => !shown)}
              />
            }
            label={t.login.password}
            autoComplete="current-password"
            required
            maxLength={64}
          />
        </Column>
        <Button type="submit" fillWidth loading={submitting} label={t.login.submit} />
        {demoPassword && (
          <Column gap="12" padding="16" radius="m" border background="neutral-alpha-weak">
            <Text variant="label-strong-s">{t.login.demoTitle}</Text>
            <Column gap="8">
              {demoAccounts.map(({ email, role }) => (
                <Button
                  key={email}
                  type="button"
                  variant="secondary"
                  fillWidth
                  disabled={submitting}
                  onClick={() => void submit(email, demoPassword)}
                  label={t.login.demoSubmit[role]}
                />
              ))}
            </Column>
            <Column gap="4">
              {demoAccounts.map(({ email, role }) => (
                <Text key={email} variant="body-default-s" onBackground="neutral-weak">
                  {t.roles[role]}: <Text variant="code-default-s">{email}</Text>
                </Text>
              ))}
              <Text variant="body-default-s" onBackground="neutral-weak" style={{ overflowWrap: 'anywhere' }}>
                {t.login.password}: <Text variant="code-default-s">{demoPassword}</Text>
              </Text>
            </Column>
          </Column>
        )}
      </Column>
    </Column>
  )
}
