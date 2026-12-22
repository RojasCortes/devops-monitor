import { Button, Column, Dialog, Feedback, Input, Select } from '@once-ui-system/core'
import { useState, type FormEvent } from 'react'
import { useI18n } from '../../i18n/useI18n'
import { readProblem } from '../../lib/problem'
import type { User } from '../auth/authApi'
import { createUser } from './usersApi'

export function UserDialog({ onClose, onSaved }: { onClose: () => void; onSaved: (name: string) => void }) {
  const { t } = useI18n()
  const [role, setRole] = useState<User['role']>('VIEWER')
  const [problem, setProblem] = useState<ReturnType<typeof readProblem> | null>(null)
  const [saving, setSaving] = useState(false)
  const errors = problem?.fields ?? {}
  const field = (name: string) => ({ id: `user-${name}`, name, required: true, error: Boolean(errors[name]), errorMessage: errors[name] })

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name))
    setSaving(true)
    setProblem(null)
    try {
      await createUser({ name: text('name'), email: text('email'), password: text('password'), role })
      onSaved(text('name'))
    } catch (error) {
      setProblem(readProblem(error, t))
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      closeOnClickaway={false}
      closeLabel={t.close}
      title={t.users.new}
      footer={
        <>
          <Button variant="secondary" label={t.cancel} onClick={onClose} />
          <Button type="submit" form="user-form" loading={saving} label={t.save} />
        </>
      }
    >
      <Column as="form" id="user-form" onSubmit={handleSubmit} fillWidth gap="16">
        {problem && Object.keys(errors).length === 0 && <Feedback tone="danger" description={problem.message} />}
        <Input {...field('name')} label={t.users.name} maxLength={80} autoComplete="off" />
        <Input {...field('email')} type="email" label={t.users.email} maxLength={254} autoComplete="off" />
        {/* Shown as plain text, because it has to be handed over to that person. */}
        <Input {...field('password')} label={t.users.password} description={t.users.passwordHint} minLength={12} maxLength={64} autoComplete="off" />
        <Select
          id="user-role"
          label={t.users.role}
          description={t.users.roleHint}
          options={(['VIEWER', 'ADMIN'] as const).map((value) => ({ value, label: t.roles[value] }))}
          value={role}
          onValueChange={(value) => setRole(value as User['role'])}
        />
      </Column>
    </Dialog>
  )
}
