import {
  Avatar,
  Column,
  Dropdown,
  Icon,
  Logo,
  Nav,
  NavItem,
  Option,
  Row,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarProvider,
  SidebarTrigger,
  SkipLink,
  Spinner,
  Text,
  ThemeSwitcher,
  useSidebar,
  type IconName,
} from '@once-ui-system/core'
import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../features/auth/useAuth'
import { LanguageSwitcher } from '../i18n/LanguageSwitcher'
import { useI18n } from '../i18n/useI18n'
import { initials } from '../lib/format'
import { HealthLine } from './HealthLine'

type NavLink = { path: string; label: string; icon: IconName }

export function AppLayout() {
  const { state, signOut } = useAuth()
  const { t } = useI18n()
  const { pathname } = useLocation()
  if (state.status !== 'signedIn') return null
  const { user } = state

  const links: NavLink[] = [
    { path: '/dashboard', label: t.nav.dashboard, icon: 'barChart' },
    { path: '/services', label: t.nav.services, icon: 'globe' },
    { path: '/incidents', label: t.nav.incidents, icon: 'warning' },
    { path: '/deployments', label: t.nav.deployments, icon: 'rocket' },
    { path: '/pipelines', label: t.nav.pipelines, icon: 'layers' },
    { path: '/alerts', label: t.nav.alerts, icon: 'bell' },
    ...(user.role === 'ADMIN' ? [{ path: '/users', label: t.nav.users, icon: 'people' } satisfies NavLink] : []),
  ]

  return (
    <SidebarProvider persist="devops-monitor-rail" defaultCollapsed>
      <SkipLink href="#main" label={t.nav.skipToContent} />
      <Row fillWidth height="100dvh">
        <Sidebar aria-label="DevOps Monitor" expandOnHover borderRight="neutral-alpha-medium">
          <Brand />
          <SidebarContent>
            <Nav tone="brand" aria-label={t.nav.main}>
              {links.map(({ path, label, icon }) => (
                <NavItem
                  key={path}
                  href={path}
                  icon={icon}
                  label={label}
                  selected={pathname === path || pathname.startsWith(`${path}/`)}
                />
              ))}
            </Nav>
          </SidebarContent>
          <SidebarFooter>
            <Nav aria-label={t.nav.account}>
              <Dropdown
                placement="top-start"
                trigger={<NavItem label={user.name} prefix={<Avatar size="xs" value={initials(user.name)} />} />}
              >
                <Column padding="4" gap="2" minWidth="12rem">
                  <Column paddingX="12" paddingY="8">
                    <Text textVariant="label-strong-s">{t.roles[user.role]}</Text>
                    <Text textVariant="body-default-s" onBackground="neutral-medium">
                      {user.email}
                    </Text>
                  </Column>
                  <Option
                    value="sign-out"
                    label={t.nav.signOut}
                    prefix={<Icon name="logout" size="s" />}
                    onClick={signOut}
                  />
                </Column>
              </Dropdown>
            </Nav>
          </SidebarFooter>
        </Sidebar>

        <Column
          as="main"
          id="main"
          flex={1}
          minWidth={0}
          overflowY="auto"
          horizontal="center"
          background="page"
        >
          <Row fillWidth vertical="center" horizontal="between" gap="8" paddingX="24" paddingY="8" marginBottom="16" borderBottom="neutral-alpha-medium" s={{ paddingX: '16' }}>
            {/* Folds the sidebar, or opens its drawer on a phone. */}
            <Row gap="8" vertical="center">
              <SidebarTrigger />
              <HealthLine />
            </Row>
            <Row gap="8" vertical="center">
              <LanguageSwitcher />
              <ThemeSwitcher collapsed />
            </Row>
          </Row>
          <Column maxWidth="xl" paddingX="24" paddingBottom="32" gap="24" fitHeight s={{ paddingX: '16' }}>
            <Suspense fallback={<Spinner aria-label={t.loading} />}>
              <Outlet />
            </Suspense>
          </Column>
        </Column>
      </Row>
    </SidebarProvider>
  )
}

/** Folded, there is only room for the symbol. */
function Brand() {
  const { collapsed, mobile } = useSidebar()
  const folded = collapsed && !mobile
  return (
    <SidebarHeader>
      <Row vertical="center" paddingLeft="4">
        <Logo text={folded ? undefined : 'DevOps Monitor'} alt="DevOps Monitor" icon="/favicon.svg" size="s" href="/dashboard" />
      </Row>
    </SidebarHeader>
  )
}
