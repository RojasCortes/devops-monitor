import type { ChannelType, CheckError } from '../generated/prisma/enums.js'

export type SampleService = {
  name: string
  description: string
  /** Its address in the demo: /api/demo/<path>. */
  path: string
  environment: string
  repository?: string
  /** Usual response time, in milliseconds. */
  responseMs: number
  /** Always failing. */
  down?: boolean
  /** Fails a few minutes out of every 30, so visitors can watch an incident open and close. */
  unstable?: boolean
  paused?: boolean
}

export const people = [
  { name: 'Alex Morgan', email: 'demo@example.com', role: 'ADMIN' },
  { name: 'Maria Lopez', email: 'maria@example.com', role: 'VIEWER' },
] as const

export const services: SampleService[] = [
  {
    name: 'Online store',
    description: 'What customers see. Simulated service.',
    path: 'store',
    environment: 'Production',
    repository: 'acme/store',
    responseMs: 120,
  },
  {
    name: 'Store API',
    description: 'Catalog, carts and orders. Simulated service.',
    path: 'store-api',
    environment: 'Production',
    repository: 'acme/store-api',
    responseMs: 70,
  },
  {
    name: 'Payments',
    description: 'Fails a few minutes every half hour, to show how incidents work. Simulated service.',
    path: 'payments',
    environment: 'Production',
    repository: 'acme/payments',
    responseMs: 210,
    unstable: true,
  },
  {
    name: 'Reports',
    description: 'Monthly reports for the finance team. Simulated service.',
    path: 'reports',
    environment: 'Production',
    repository: 'acme/reports',
    responseMs: 380,
    down: true,
  },
  {
    name: 'Store API staging',
    description: 'Where changes are tried before production. Simulated service.',
    path: 'store-api-staging',
    environment: 'Staging',
    repository: 'acme/store-api',
    responseMs: 95,
  },
  {
    name: 'Old intranet',
    description: 'Paused while it is being replaced. Simulated service.',
    path: 'intranet',
    environment: 'Production',
    responseMs: 260,
    paused: true,
  },
]

type SampleIncident = {
  service: string
  daysAgo: number
  minutes: number
  error: CheckError
  statusCode?: number
  note?: string
  /** A deployment shortly before it. */
  afterDeployment?: string
}

export const incidents: SampleIncident[] = [
  {
    service: 'Store API',
    daysAgo: 3,
    minutes: 14,
    error: 'STATUS',
    statusCode: 500,
    afterDeployment: 'v2.9.0',
    note: 'v2.9.0 needed a variable that production did not have. Rolled back to v2.8.4 and added it to the checklist.',
  },
  {
    service: 'Online store',
    daysAgo: 9,
    minutes: 6,
    error: 'TIMEOUT',
    note: 'Traffic peak during the campaign. Raised the number of instances.',
  },
  {
    service: 'Payments',
    daysAgo: 12,
    minutes: 41,
    error: 'STATUS',
    statusCode: 503,
    note: 'Outage of the payment provider. Nothing to fix on our side.',
  },
  { service: 'Reports', daysAgo: 17, minutes: 128, error: 'TIMEOUT', note: 'A slow query. Added the missing index.' },
  { service: 'Online store', daysAgo: 26, minutes: 9, error: 'TLS', note: 'The certificate expired. Renewal is now automatic.' },
]

export const channels: { name: string; type: ChannelType; url: string; enabled: boolean }[] = [
  { name: 'Team Slack', type: 'SLACK', url: 'https://hooks.slack.com/services/demo', enabled: true },
  { name: 'On call', type: 'WEBHOOK', url: 'https://oncall.example.com/alerts', enabled: true },
]

const stages = ['Lint', 'Unit tests', 'Build image', 'Deploy']
type SamplePipeline = {
  repository: string
  hoursAgo: number
  branch: string
  title: string
  author: string
  /** Stage where it failed, if any. */
  failedAt?: number
  /** Branches other than main are not deployed. */
  version?: string
}

export const pipelineStages = stages
export const pipelines: SamplePipeline[] = [
  { repository: 'acme/store', hoursAgo: 1.5, branch: 'main', title: 'Show delivery dates in the cart', author: 'mlopez', version: 'v5.12.0' },
  { repository: 'acme/store-api', hoursAgo: 5, branch: 'feature/coupons', title: 'Add coupons to orders', author: 'jcarter', failedAt: 1 },
  { repository: 'acme/payments', hoursAgo: 9, branch: 'main', title: 'Retry charges after a timeout', author: 'pshah', version: 'v1.21.3' },
  { repository: 'acme/store-api', hoursAgo: 27, branch: 'main', title: 'Limit the size of uploads', author: 'jcarter', version: 'v2.9.2' },
  { repository: 'acme/reports', hoursAgo: 31, branch: 'main', title: 'Export reports to CSV', author: 'tfischer', failedAt: 3, version: 'v0.18.0' },
  { repository: 'acme/store', hoursAgo: 50, branch: 'main', title: 'Compress product photos', author: 'mlopez', version: 'v5.11.4' },
  { repository: 'acme/store-api', hoursAgo: 70, branch: 'main', title: 'Read the tax rates from the settings', author: 'jcarter', version: 'v2.9.1' },
  { repository: 'acme/payments', hoursAgo: 98, branch: 'fix/refunds', title: 'Round refunds to cents', author: 'pshah', failedAt: 0 },
  { repository: 'acme/store', hoursAgo: 122, branch: 'main', title: 'New search page', author: 'mlopez', version: 'v5.11.3' },
  { repository: 'acme/reports', hoursAgo: 170, branch: 'main', title: 'Group sales by region', author: 'tfischer', version: 'v0.17.2' },
  { repository: 'acme/payments', hoursAgo: 195, branch: 'main', title: 'Update dependencies', author: 'pshah', version: 'v1.21.2' },
]
