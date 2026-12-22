import { createServer, type IncomingHttpHeaders, type RequestListener } from 'node:http'
import type { AddressInfo } from 'node:net'

const servers: ReturnType<typeof createServer>[] = []

/** A server for the checks to call. */
export async function target(listener: RequestListener) {
  const server = createServer(listener)
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, stop: () => stop(server) }
}

/** A server whose status can change. */
export async function switchable(status = 200) {
  const state = { status }
  return { state, ...(await target((_, response) => response.writeHead(state.status).end())) }
}

/** A server that keeps what it receives, like the webhook of a chat. */
export async function inbox(status = 200) {
  const received: { headers: IncomingHttpHeaders; body: any }[] = []
  const state = { status }
  const { url } = await target((request, response) => {
    let text = ''
    request.on('data', (chunk) => (text += chunk)).on('end', () => {
      received.push({ headers: request.headers, body: JSON.parse(text) })
      response.writeHead(state.status).end()
    })
  })
  return { url, received, state }
}

function stop(server: ReturnType<typeof createServer>) {
  server.closeAllConnections()
  return new Promise<void>((resolve) => server.close(() => resolve()))
}

export const stopTargets = () => Promise.all(servers.splice(0).filter((s) => s.listening).map(stop))
