import { Button, Column, Dialog, Feedback, Input, Select, useToast } from '@once-ui-system/core'
import { useState, type FormEvent } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { useI18n } from '../../i18n/useI18n'
import { readProblem } from '../../lib/problem'
import { useDialog } from '../../lib/useDialog'
import { useLoad } from '../../lib/useLoad'
import { useIsAdmin } from '../auth/useAuth'
import { getServices } from '../services/servicesApi'
import { createDeployment } from './deploymentsApi'
import { DeploymentsTable } from './DeploymentsTable'

export function DeploymentsPage() {
  const { t } = useI18n()
  const isAdmin = useIsAdmin()
  const { addToast } = useToast()
  const dialog = useDialog<null>()
  const [version, setVersion] = useState(0)
  return (
    <>
      <PageHeader title={t.nav.deployments}>
        {isAdmin && <Button prefixIcon="plus" label={t.deployments.record} onClick={() => dialog.show(null)} />}
      </PageHeader>
      <DeploymentsTable key={version} />
      {dialog.open && (
        <DeploymentDialog
          onClose={dialog.close}
          onSaved={() => {
            addToast({ tone: 'success', children: t.deployments.recorded })
            dialog.close()
            setVersion((current) => current + 1)
          }}
        />
      )}
    </>
  )
}

/** For what GitHub does not report by itself. */
function DeploymentDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n()
  const { data: services } = useLoad(getServices)
  const [serviceId, setServiceId] = useState('')
  const [status, setStatus] = useState<'SUCCEEDED' | 'FAILED'>('SUCCEEDED')
  const [problem, setProblem] = useState<ReturnType<typeof readProblem> | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const version = String(new FormData(event.currentTarget).get('version'))
    if (!serviceId) {
      setProblem({ message: '', fields: { serviceId: t.deployments.chooseService } })
      return
    }
    setSaving(true)
    setProblem(null)
    try {
      await createDeployment({ serviceId: Number(serviceId), version, status })
      onSaved()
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
      title={t.deployments.record}
      footer={
        <>
          <Button variant="secondary" label={t.cancel} onClick={onClose} />
          <Button type="submit" form="deployment-form" loading={saving} label={t.save} />
        </>
      }
    >
      <Column as="form" id="deployment-form" onSubmit={handleSubmit} fillWidth gap="16">
        {problem && Object.keys(problem.fields).length === 0 && <Feedback tone="danger" description={problem.message} />}
        <Select
          id="deployment-service"
          label={t.incidents.service}
          options={(services ?? []).map(({ id, name }) => ({ value: String(id), label: name }))}
          value={serviceId}
          onValueChange={(value) => setServiceId(String(value))}
          error={Boolean(problem?.fields.serviceId)}
          errorMessage={problem?.fields.serviceId}
        />
        <Input
          id="deployment-version"
          name="version"
          label={t.deployments.version}
          description={t.deployments.versionHint}
          required
          maxLength={80}
          error={Boolean(problem?.fields.version)}
          errorMessage={problem?.fields.version}
        />
        <Select
          id="deployment-status"
          label={t.deployments.result}
          options={(['SUCCEEDED', 'FAILED'] as const).map((value) => ({ value, label: t.runs[value] }))}
          value={status}
          onValueChange={(value) => setStatus(value as typeof status)}
        />
      </Column>
    </Dialog>
  )
}
