import { Injectable, Logger, type BeforeApplicationShutdown } from '@nestjs/common'
import { AlertsService } from '../alerts/alerts.service.js'
import { ChecksService } from './checks.service.js'

const TICK_MS = 1000
const CLEAN_UP_MS = 3_600_000
/** At most this many checks at once, and as many alerts. */
const CONCURRENCY = 20

/** The scheduled process: every second it starts the checks and the alerts that are due. */
@Injectable()
export class Worker implements BeforeApplicationShutdown {
  private readonly log = new Logger(Worker.name)
  private readonly checking = new Set<Promise<unknown>>()
  private readonly sending = new Set<Promise<unknown>>()
  private timer?: NodeJS.Timeout
  private ticking?: Promise<void>
  private stopped = false
  private cleanedAt = 0

  constructor(
    private readonly checks: ChecksService,
    private readonly alerts: AlertsService,
  ) {}

  start() {
    this.log.log('Checks are running')
    this.schedule(0)
  }

  /** Finishes what has begun, so no result is lost. */
  async beforeApplicationShutdown() {
    this.stopped = true
    clearTimeout(this.timer)
    await this.ticking
    await Promise.all([...this.checking, ...this.sending])
  }

  private schedule(delay: number) {
    this.timer = setTimeout(() => {
      this.ticking = this.tick()
        // Such as the database being down. The next tick tries again.
        .catch((error: unknown) => this.log.error(error))
        .finally(() => {
          if (!this.stopped) this.schedule(TICK_MS)
        })
    }, delay)
  }

  private async tick() {
    // They continue on their own, so a slow service does not hold up the others.
    await this.fill(this.checking, (free) => this.checks.claimDue(free), (service) => this.checks.run(service))
    await this.fill(this.sending, (free) => this.alerts.claimDue(free), (id) => this.alerts.send(id))
    if (Date.now() - this.cleanedAt > CLEAN_UP_MS) {
      this.cleanedAt = Date.now()
      await this.checks.deleteOld()
    }
  }

  private async fill<T>(running: Set<Promise<unknown>>, claim: (free: number) => Promise<T[]>, run: (item: T) => Promise<unknown>) {
    const free = CONCURRENCY - running.size
    if (free <= 0) return
    for (const item of await claim(free)) {
      const job: Promise<unknown> = run(item)
        .catch((error: unknown) => this.log.error(error))
        .finally(() => running.delete(job))
      running.add(job)
    }
  }
}
