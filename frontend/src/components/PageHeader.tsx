import { Heading, Row } from '@once-ui-system/core'
import type { ReactNode } from 'react'

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Row fillWidth horizontal="between" vertical="center" gap="16" wrap>
      <Heading as="h1" textVariant="heading-strong-xl">
        {title}
      </Heading>
      {children}
    </Row>
  )
}
