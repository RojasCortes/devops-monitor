import {
  AdapterProvider,
  IconProvider,
  LayoutProvider,
  ThemeProvider,
  ToastProvider,
  type AdapterLinkProps,
} from '@once-ui-system/core'
import type { ReactNode, RefAttributes } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { style } from './once-ui.config'

function RouterLink({ href, ...props }: AdapterLinkProps & RefAttributes<HTMLAnchorElement>) {
  return <Link to={href} {...props} />
}

// Once UI links and navigation go through React Router instead of reloading the page.
const adapters = {
  Link: RouterLink,
  usePathname: () => useLocation().pathname,
  useNavigate,
}

export function UiProviders({ children }: { children: ReactNode }) {
  return (
    <AdapterProvider adapters={adapters}>
      <LayoutProvider>
        <ThemeProvider {...style}>
          <ToastProvider>
            <IconProvider>{children}</IconProvider>
          </ToastProvider>
        </ThemeProvider>
      </LayoutProvider>
    </AdapterProvider>
  )
}
