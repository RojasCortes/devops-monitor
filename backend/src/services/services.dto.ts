import { IsBoolean, IsOptional, registerDecorator } from 'class-validator'
import { ServiceStatus } from '../generated/prisma/enums.js'
import { IntBetween, LongText, message, Optional, RequiredText } from '../shared/validation.js'

/** What a target address needs. Returns the reason it is not valid. */
function problemWithTarget(value: unknown) {
  if (typeof value !== 'string' || !URL.canParse(value)) return 'invalidUrl'
  const { protocol, hostname, port, username, password, pathname } = new URL(value)
  if (username || password) return 'urlCredentials'
  if (!hostname) return 'invalidUrl'
  if (protocol === 'tcp:') return port && port !== '0' && ['', '/'].includes(pathname) ? undefined : 'invalidUrl'
  return protocol === 'http:' || protocol === 'https:' ? undefined : 'invalidUrl'
}

const Target = () => (object: object, propertyName: string) =>
  registerDecorator({
    name: 'target',
    target: object.constructor,
    propertyName,
    validator: {
      validate: (value: unknown) => !problemWithTarget(value),
      defaultMessage: (failed) => problemWithTarget(failed?.value) ?? 'invalid',
    },
  })

const Repository = () => (object: object, propertyName: string) =>
  registerDecorator({
    name: 'repository',
    target: object.constructor,
    propertyName,
    options: { message: 'invalidRepository' },
    validator: { validate: (value: unknown) => typeof value === 'string' && /^([\w.-]+\/[\w.-]+)?$/.test(value) },
  })

export class CreateServiceRequest {
  @RequiredText(80)
  name: string

  @Optional()
  @LongText(300)
  description?: string

  /** http://, https:// or tcp://host:port */
  @Target()
  @RequiredText(500)
  url: string

  @RequiredText(40)
  environment: string = 'Production'

  /** GitHub repository as owner/name. Its pipelines and deployments are shown with the service. */
  @Optional()
  @Repository()
  @LongText(140)
  repository?: string

  @IntBetween(30, 3600)
  intervalSeconds: number = 60

  @IntBetween(1, 30)
  timeoutSeconds: number = 10

  /** Consecutive failed checks before opening an incident. */
  @IntBetween(1, 10)
  failureThreshold: number = 2

  /** The only status that counts as available. Null accepts any 2xx or 3xx. */
  @IsOptional()
  @IntBetween(100, 599)
  expectedStatus?: number | null
}

export class UpdateServiceRequest {
  @Optional()
  @RequiredText(80)
  name?: string

  @Optional()
  @LongText(300)
  description?: string

  @Optional()
  @Target()
  @RequiredText(500)
  url?: string

  @Optional()
  @RequiredText(40)
  environment?: string

  /** An empty text removes it. */
  @Optional()
  @Repository()
  @LongText(140)
  repository?: string

  @Optional()
  @IntBetween(30, 3600)
  intervalSeconds?: number

  @Optional()
  @IntBetween(1, 30)
  timeoutSeconds?: number

  @Optional()
  @IntBetween(1, 10)
  failureThreshold?: number

  @IsOptional()
  @IntBetween(100, 599)
  expectedStatus?: number | null

  /** False pauses the checks. */
  @Optional()
  @IsBoolean(message)
  enabled?: boolean
}

export class ServiceResponse {
  id: number
  name: string
  description: string
  url: string
  environment: string
  repository: string | null
  intervalSeconds: number
  timeoutSeconds: number
  failureThreshold: number
  expectedStatus: number | null
  enabled: boolean
  /** UNKNOWN until enough checks have run, and while paused. */
  status: ServiceStatus
  lastCheckAt: Date | null
  lastResponseMs: number | null
}

export class DayResponse {
  /** A UTC day. */
  day: string
  checks: number
  failures: number
}

export class ServiceSummaryResponse extends ServiceResponse {
  /** Share of successful checks in the last 30 days, from 0 to 1. Null without checks. */
  uptime: number | null
  /** The last 30 days, including the ones without checks. */
  days: DayResponse[]
}

export class ServiceDetailResponse extends ServiceSummaryResponse {
  /** The same share, over other periods. */
  uptimes: { day: number | null; week: number | null; month: number | null; quarter: number | null }
}

export class ResponseTimePoint {
  at: Date
  /** Average of the successful checks. Null when there were none. */
  responseMs: number | null
  checks: number
  failures: number
}
