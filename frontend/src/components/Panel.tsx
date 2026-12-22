import { Column, Heading, Row, SmartLink, Text } from '@once-ui-system/core'
import type { ReactNode } from 'react'
import { useI18n } from '../i18n/useI18n'

export function Panel({ title, href, empty, flex, children }: {
  title: string
  href?: string
  /** Shown instead of the children. */
  empty?: string | false
  flex?: 1 | 2
  children?: ReactNode
}) {
  const { t } = useI18n()
  return (
    <Column as="section" fillWidth minWidth={0} flex={flex} border radius="l" padding="16" gap="12">
      <Row fillWidth horizontal="between" vertical="center" gap="8">
        <Heading as="h2" textVariant="heading-strong-s">
          {title}
        </Heading>
        {href && (
          <SmartLink href={href} aria-label={`${t.viewAll}: ${title}`} style={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
            {t.viewAll}
          </SmartLink>
        )}
      </Row>
      {empty ? (
        <Text textVariant="body-default-s" onBackground="neutral-medium">
          {empty}
        </Text>
      ) : (
        children
      )}
    </Column>
  )
}
