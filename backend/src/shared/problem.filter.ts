import { Catch, HttpException, Logger, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common'
import type { Request, Response } from 'express'
import { STATUS_CODES } from 'node:http'
import { ApiError } from './api-error.js'
import { translate, type Language, type Message, type MessageKey } from './messages.js'

const generic: Record<number, MessageKey> = {
  400: 'badRequest',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'notFound',
  429: 'tooManyRequests',
}

/** Answers every error as application/problem+json (RFC 9457), in the language the client asks for. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger(ProblemFilter.name)

  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>()
    const language: Language = host.switchToHttp().getRequest<Request>().acceptsLanguages(['en', 'es']) === 'es' ? 'es' : 'en'

    const status = statusOf(error)
    if (status >= 500) this.log.error(error)
    const detail: Message =
      error instanceof ApiError ? error.detail : [generic[status] ?? (status >= 500 ? 'internalError' : 'badRequest')]
    const fields = error instanceof ApiError ? Object.entries(error.fields) : []

    if (response.headersSent) return response.end()
    if (status === 401) response.setHeader('WWW-Authenticate', 'Bearer')
    if (error instanceof ApiError && error.retryAfterSeconds) {
      response.setHeader('Retry-After', error.retryAfterSeconds)
    }
    response
      .status(status)
      .type('application/problem+json')
      .send(
        JSON.stringify({
          title: STATUS_CODES[status],
          status,
          detail: translate(detail, language),
          ...(fields.length > 0 && {
            errors: Object.fromEntries(fields.map(([field, message]) => [field, translate(message, language)])),
          }),
        }),
      )
  }
}

function statusOf(error: unknown) {
  if (error instanceof ApiError) return error.status
  if (error instanceof HttpException) return error.getStatus()
  // Express reports an unreadable body with a plain error that carries its status.
  const status = (error as { status?: unknown } | null)?.status
  return typeof status === 'number' && status >= 400 && status < 500 ? status : 500
}
