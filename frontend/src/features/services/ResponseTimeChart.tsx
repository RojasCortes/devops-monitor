import { Text } from '@once-ui-system/core'
import { LineChart } from '@once-ui-system/core/data'
import { useCallback } from 'react'
import { useI18n } from '../../i18n/useI18n'
import { formatTime } from '../../lib/format'
import { LIVE_MS, useLoad } from '../../lib/useLoad'
import { getDeployments } from '../deployments/deploymentsApi'
import { getResponseTimes, type Service } from './servicesApi'

const STEP = 15 * 60_000

/** The last 24 hours, with the deployments marked on them. */
export function ResponseTimeChart({ service: { id } }: { service: Service }) {
  const { language, t } = useI18n()
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [times, deployments] = await Promise.all([
        getResponseTimes(id, signal),
        getDeployments({ serviceId: id, page: 0, size: 10 }, signal),
      ])
      return { times, deployments: deployments.items }
    },
    [id],
  )
  const { data, loading, failed } = useLoad(load, LIVE_MS)

  if (data && !data.times.some(({ responseMs }) => responseMs !== null)) {
    return (
      <Text textVariant="body-default-s" onBackground="neutral-medium">
        {t.services.noTimes}
      </Text>
    )
  }
  // Times repeat after a day, so the first step is left out.
  const times = (data?.times ?? []).slice(1)
  const slotOf = (at: string) => formatTime(new Date(Math.floor(new Date(at).getTime() / STEP) * STEP).toISOString(), language)
  const deployments = (data?.deployments ?? []).filter(({ startedAt }) => times.length > 0 && startedAt >= times[0].at)

  return (
    <LineChart
      height="16rem"
      border={false}
      loading={loading && !data}
      error={failed && !data}
      curve="monotone"
      variant="gradient"
      data={times.map(({ at, responseMs }) => ({ time: formatTime(at, language), ms: responseMs ?? undefined }))}
      xKey="time"
      series={{ key: 'ms', label: t.services.responseTime, color: 'brand' }}
      annotations={deployments.map(({ startedAt, version }) => ({ x: slotOf(startedAt), label: version }))}
      valueFormat={(value) => `${Math.round(value)} ms`}
      legend={{ display: false }}
      aria-label={t.services.responseTime}
    />
  )
}
