import { createServer } from 'node:http'
import type { Request, Response, NextFunction } from 'express'
import type { ChecksMetrics } from './metrics.js'

/** Serves /metrics on a port of its own, which is not published to the internet. */
export function serveMetrics(metrics: ChecksMetrics, port: number) {
  const server = createServer((request, response) => {
    if (request.url !== '/metrics') {
      response.writeHead(404).end()
      return
    }
    metrics.registry.metrics().then(
      (text) => response.writeHead(200, { 'Content-Type': metrics.registry.contentType }).end(text),
      () => response.writeHead(500).end(),
    )
  })
  return new Promise<typeof server>((resolve, reject) => {
    server.once('error', reject).listen(port, () => resolve(server))
  })
}

/** Measures the API requests. */
export function measureRequests(metrics: ChecksMetrics) {
  return (request: Request, response: Response, next: NextFunction) => {
    const start = performance.now()
    response.on('finish', () => {
      // The route and not the path, so there is one series per endpoint and not one per id.
      const path = (request.route as { path?: unknown } | undefined)?.path
      const route = typeof path === 'string' ? path : 'other'
      metrics.requested(request.method, route, response.statusCode, performance.now() - start)
    })
    next()
  }
}
