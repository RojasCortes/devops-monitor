import axios from 'axios'
import { getLanguage } from './language'
import { clearToken, getToken } from './session'

// Free hosting puts the API to sleep; the first request waits while it starts.
export const api = axios.create({ baseURL: '/', timeout: 180_000 })

let onSessionExpired = () => {}

/** Called when the API stops accepting the current token. */
export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler
}

api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  // The API writes its error messages in this language.
  config.headers['Accept-Language'] = getLanguage()
  return config
})

api.interceptors.response.use(undefined, (error: unknown) => {
  // A 401 without a token is a failed login, not an expired session.
  if (isUnauthorized(error) && getToken()) {
    clearToken()
    onSessionExpired()
  }
  return Promise.reject(error)
})

export function isUnauthorized(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 401
}

export function isTooManyAttempts(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 429
}

/** The API understood the request and refused it, as opposed to being down. */
export function isRejected(error: unknown) {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined
  return status !== undefined && status >= 400 && status < 500
}
