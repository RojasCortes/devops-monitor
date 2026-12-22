import type { ServiceDay } from '../generated/prisma/client.js'
import { addDays, startOfDay, toDay } from '../shared/days.js'
import type { DayResponse } from './services.dto.js'

/** Share of successful checks, from 0 to 1. Null without checks. */
export function uptimeOf(totals: { checks: number; failures: number }[]) {
  const checks = totals.reduce((sum, total) => sum + total.checks, 0)
  const failures = totals.reduce((sum, total) => sum + total.failures, 0)
  return checks === 0 ? null : (checks - failures) / checks
}

/** The first of the last `count` days, today included. */
export const firstOf = (count: number) => addDays(startOfDay(new Date()), 1 - count)

/** One entry per day, including the ones without checks. */
export function lastDays(count: number, totals: Pick<ServiceDay, 'day' | 'checks' | 'failures'>[]): DayResponse[] {
  const byDay = new Map(totals.map((total) => [toDay(total.day), total]))
  return Array.from({ length: count }, (_, i) => {
    const day = toDay(addDays(firstOf(count), i))
    const { checks = 0, failures = 0 } = byDay.get(day) ?? {}
    return { day, checks, failures }
  })
}
