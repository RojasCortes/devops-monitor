export class Settings {
  readonly port: number
  /** Apart from the public port, so metrics never leave the internal network.  */
  readonly metricsPort: number
  readonly databaseUrl: string
  readonly jwtSecret: string
  /** Proxies in front of the server, whose X-Forwarded-For can be trusted. */
  readonly proxyHops: number
  /** Whether this process runs the checks and sends the alerts, besides answering requests. */
  readonly checksEnabled: boolean
  readonly allowPrivateTargets: boolean
  readonly checkRetentionDays: number
  readonly githubWebhookSecret: string
  readonly admin: { name: string; email: string; password: string }
  readonly demo: { enabled: boolean; password: string }

  constructor(env: Record<string, string | undefined>) {
    this.port = Number(env.PORT || 3001)
    this.metricsPort = Number(env.METRICS_PORT || 9464)
    this.databaseUrl = env.DATABASE_URL || ''
    this.jwtSecret = env.JWT_SECRET || ''
    this.proxyHops = Number(env.PROXY_HOPS || 0)
    this.checksEnabled = env.CHECKS_ENABLED !== 'false'
    this.allowPrivateTargets = env.ALLOW_PRIVATE_TARGETS === 'true'
    this.checkRetentionDays = Number(env.CHECK_RETENTION_DAYS || 7)
    this.githubWebhookSecret = env.GITHUB_WEBHOOK_SECRET || ''
    this.admin = {
      name: env.ADMIN_NAME || 'Administrator',
      email: (env.ADMIN_EMAIL || '').trim().toLowerCase(),
      password: env.ADMIN_PASSWORD || '',
    }
    this.demo = { enabled: env.DEMO_ENABLED === 'true', password: env.DEMO_PASSWORD || 'monitor-demo' }

    if (!this.databaseUrl) throw new Error('DATABASE_URL must be set')
    if (this.jwtSecret.length < 32) throw new Error('JWT_SECRET must have at least 32 characters')
    // Fewer would leave gaps in the charts of the last 24 hours. NaN fails too.
    if (!(this.checkRetentionDays >= 2)) throw new Error('CHECK_RETENTION_DAYS must be 2 or more')
  }
}
