import { Button, Column, Dialog, Feedback, Grid, Input } from '@once-ui-system/core'
import { useState, type FormEvent } from 'react'
import { useI18n } from '../../i18n/useI18n'
import { readProblem } from '../../lib/problem'
import { createService, updateService, type Service, type ServiceInput } from './servicesApi'

const FORM_ID = 'service-form'

type Props = {
  open: boolean
  service: Service | null
  onClose: () => void
  onSaved: (service: Service) => void
}

/** Mount it with a new `key` each time it opens. */
export function ServiceDialog({ open, service, onClose, onSaved }: Props) {
  const { t } = useI18n()
  const [problem, setProblem] = useState<ReturnType<typeof readProblem> | null>(null)
  const [saving, setSaving] = useState(false)
  const errors = problem?.fields ?? {}
  const field = (name: keyof ServiceInput) => ({
    id: `service-${name}`,
    name,
    label: t.services.fields[name],
    error: Boolean(errors[name]),
    errorMessage: errors[name],
  })
  const number = (name: keyof ServiceInput, min: number, max: number) => ({
    ...field(name),
    type: 'number' as const,
    min,
    max,
    required: true,
  })

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: keyof ServiceInput) => String(form.get(name)).trim()
    const input: ServiceInput = {
      name: text('name'),
      url: text('url'),
      description: text('description'),
      environment: text('environment'),
      repository: text('repository'),
      intervalSeconds: Number(text('intervalSeconds')),
      timeoutSeconds: Number(text('timeoutSeconds')),
      failureThreshold: Number(text('failureThreshold')),
      expectedStatus: text('expectedStatus') ? Number(text('expectedStatus')) : null,
    }
    setSaving(true)
    setProblem(null)
    try {
      onSaved(service ? await updateService(service.id, input) : await createService(input))
    } catch (error) {
      setProblem(readProblem(error, t))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      closeOnClickaway={false}
      closeLabel={t.close}
      title={service ? t.services.edit : t.services.new}
      footer={
        <>
          <Button variant="secondary" label={t.cancel} onClick={onClose} />
          <Button type="submit" form={FORM_ID} loading={saving} label={t.save} />
        </>
      }
    >
      <Column as="form" id={FORM_ID} onSubmit={handleSubmit} fillWidth gap="16">
        {problem && Object.keys(errors).length === 0 && <Feedback tone="danger" description={problem.message} />}
        <Input {...field('name')} required maxLength={80} defaultValue={service?.name} />
        <Input
          {...field('url')}
          required
          maxLength={500}
          description={t.services.urlHint}
          defaultValue={service?.url}
          autoCapitalize="none"
          spellCheck={false}
        />
        <Input {...field('description')} maxLength={300} defaultValue={service?.description} />
        <Grid fillWidth columns="2" gap="16" s={{ columns: '1' }}>
          <Input {...field('environment')} required maxLength={40} defaultValue={service?.environment ?? 'Production'} />
          <Input
            {...field('repository')}
            maxLength={140}
            description={t.services.repositoryHint}
            defaultValue={service?.repository ?? ''}
            autoCapitalize="none"
            spellCheck={false}
          />
          <Input {...number('intervalSeconds', 30, 3600)} defaultValue={service?.intervalSeconds ?? 60} />
          <Input {...number('timeoutSeconds', 1, 30)} defaultValue={service?.timeoutSeconds ?? 10} />
          <Input
            {...number('failureThreshold', 1, 10)}
            description={t.services.thresholdHint}
            defaultValue={service?.failureThreshold ?? 2}
          />
          <Input
            {...number('expectedStatus', 100, 599)}
            required={false}
            description={t.services.statusHint}
            defaultValue={service?.expectedStatus ?? ''}
          />
        </Grid>
      </Column>
    </Dialog>
  )
}
