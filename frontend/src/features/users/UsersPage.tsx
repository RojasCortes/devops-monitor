import { Button, Row, Select, Table, useToast, type TableColumn } from '@once-ui-system/core'
import { useRef } from 'react'
import { LoadFailed } from '../../components/LoadFailed'
import { PageHeader } from '../../components/PageHeader'
import SquishSwitch from '../../components/reactbits/SquishSwitch'
import { useI18n } from '../../i18n/useI18n'
import { readProblem } from '../../lib/problem'
import { useDialog } from '../../lib/useDialog'
import { useLoad } from '../../lib/useLoad'
import type { User } from '../auth/authApi'
import { useCurrentUser } from '../auth/useAuth'
import { UserDialog } from './UserDialog'
import { getUsers, updateUser, type Account } from './usersApi'

export function UsersPage() {
  const { t } = useI18n()
  const me = useCurrentUser()
  const { addToast } = useToast()
  const { data, loading, failed, reload } = useLoad(getUsers)
  const dialog = useDialog<null>()

  // Dragging the switch back and forth reports several changes; only the first one counts.
  const pending = useRef(new Set<number>())

  async function change(user: Account, changes: Partial<Pick<Account, 'role' | 'active'>>) {
    if (pending.current.has(user.id)) return
    pending.current.add(user.id)
    try {
      await updateUser(user.id, changes)
      addToast({ tone: 'success', children: t.saved(user.name) })
    } catch (error) {
      addToast({ tone: 'danger', children: readProblem(error, t).message })
    } finally {
      pending.current.delete(user.id)
      reload()
    }
  }

  const columns: TableColumn<Account>[] = [
    { key: 'name', header: t.users.name, phone: 'title' },
    { key: 'email', header: t.users.email, phone: 'subtitle' },
    {
      key: 'role',
      header: t.users.role,
      phone: 'meta',
      cell: (user) =>
        // People cannot take away their own access.
        user.id === me.id ? (
          t.roles[user.role]
        ) : (
          <Row width="13rem">
            <Select
              id={`role-${user.id}`}
              size="xxs"
              aria-label={t.users.roleOf(user.name)}
              options={(['VIEWER', 'ADMIN'] as const).map((value) => ({ value, label: t.roles[value] }))}
              value={user.role}
              onValueChange={(role) => role !== user.role && void change(user, { role: role as User['role'] })}
            />
          </Row>
        ),
    },
    {
      key: 'active',
      header: t.users.access,
      phone: 'trailing',
      cell: (user) => (
        <SquishSwitch
          checked={user.active}
          disabled={user.id === me.id}
          onChange={(active) => void change(user, { active })}
          ariaLabel={t.users.accessOf(user.name)}
          width={40}
          height={22}
          trackColor="var(--neutral-solid-medium)"
          trackOnColor="var(--brand-solid-strong)"
          thumbColor="var(--static-white)"
          thumbOnColor="var(--static-white)"
        />
      ),
    },
  ]

  return (
    <>
      <PageHeader title={t.nav.users}>
        <Button prefixIcon="personAdd" label={t.users.new} onClick={() => dialog.show(null)} />
      </PageHeader>
      {failed ? (
        <LoadFailed title={t.users.loadFailed} onRetry={reload} />
      ) : (
        <Table
          aria-label={t.nav.users}
          columns={columns}
          rows={data ?? []}
          getRowId={(user) => String(user.id)}
          getRowLabel={(user) => user.name}
          loading={loading}
          keepRowsWhileLoading={data !== undefined}
        />
      )}
      {dialog.open && (
        <UserDialog
          onClose={dialog.close}
          onSaved={(name) => {
            addToast({ tone: 'success', children: t.saved(name) })
            dialog.close()
            reload()
          }}
        />
      )}
    </>
  )
}
