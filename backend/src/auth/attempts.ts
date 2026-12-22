import { Injectable } from '@nestjs/common'
import { ApiError } from '../shared/api-error.js'

const MAX_ATTEMPTS = 5
const WINDOW_MS = 15 * 60_000
const MAX_ENTRIES = 10_000

/** Limits password guessing. Kept in memory, so it covers a single server. */
@Injectable()
export class Attempts {
  private readonly counters = new Map<string, { count: number; until: number }>()

  /** Refuses to continue once `key` has used all its attempts. */
  check(key: string) {
    const entry = this.counters.get(key)
    if (!entry || entry.count < MAX_ATTEMPTS) return
    const remaining = entry.until - Date.now()
    if (remaining <= 0) return
    throw new ApiError(429, ['tooManyAttempts', Math.ceil(remaining / 60_000)], {
      retryAfterSeconds: Math.ceil(remaining / 1000),
    })
  }

  count(key: string) {
    const now = Date.now()
    if (this.counters.size >= MAX_ENTRIES) {
      for (const [other, { until }] of this.counters) if (until <= now) this.counters.delete(other)
      // Still full of recent entries: drop the oldest instead of growing without limit.
      if (this.counters.size >= MAX_ENTRIES) this.counters.delete(this.counters.keys().next().value!)
    }
    const entry = this.counters.get(key)
    if (entry && entry.until > now) entry.count++
    else this.counters.set(key, { count: 1, until: now + WINDOW_MS })
  }

  reset(key: string) {
    this.counters.delete(key)
  }

  clear() {
    this.counters.clear()
  }
}
