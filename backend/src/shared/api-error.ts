import type { Message } from './messages.js'

/** An error whose message is meant for the person using the application. ProblemFilter translates it. */
export class ApiError extends Error {
  readonly status: number
  readonly detail: Message
  readonly fields: Record<string, Message>
  readonly retryAfterSeconds?: number

  constructor(
    status: number,
    detail: Message,
    options: { fields?: Record<string, Message>; retryAfterSeconds?: number } = {},
  ) {
    super(detail[0])
    this.status = status
    this.detail = detail
    this.fields = options.fields ?? {}
    this.retryAfterSeconds = options.retryAfterSeconds
  }
}

export const notFound = (...detail: Message) => new ApiError(404, detail)
export const forbidden = (...detail: Message) => new ApiError(403, detail)
export const conflict = (...detail: Message) => new ApiError(409, detail)
export const fieldError = (status: 400 | 409, field: string, ...message: Message) =>
  new ApiError(status, message, { fields: { [field]: message } })
