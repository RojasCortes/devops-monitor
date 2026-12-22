import axios from 'axios'
import type { Messages } from '../i18n/en'

type Problem = { detail?: string; errors?: Record<string, string> }

/** Reads the message and the per-field errors from an API problem response. */
export function readProblem(error: unknown, t: Messages): { message: string; fields: Record<string, string> } {
  const response = axios.isAxiosError<Problem>(error) ? error.response : undefined
  if (!response || response.status >= 500) {
    return { message: t.notResponding, fields: {} }
  }
  return { message: response.data?.detail ?? t.requestRejected, fields: response.data?.errors ?? {} }
}
