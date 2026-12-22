import type { NestExpressApplication } from '@nestjs/platform-express'
import express, { type Request, type Response, type NextFunction } from 'express'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Serves the web client that the Docker image packs in `folder`. In development, Vite serves it instead. */
export function serveWebClient(app: NestExpressApplication, folder: string) {
  const page = join(folder, 'index.html')
  if (!existsSync(page)) return
  app.use(
    express.static(folder, {
      index: false,
      setHeaders: (response, path) => {
        // Vite puts a hash of the content in the names of assets, so those files never change.
        const isAsset = path.startsWith(join(folder, 'assets'))
        response.setHeader('Cache-Control', isAsset ? 'public, max-age=31536000, immutable' : 'no-cache')
      },
    }),
  )
  // Paths such as /services/12 only exist in the browser, so they get the client's page.
  app.use((request: Request, response: Response, next: NextFunction) => {
    const isPage = ['GET', 'HEAD'].includes(request.method) && !/^\/api(\/|$)/.test(request.path) && !request.path.includes('.')
    if (!isPage) return next()
    response.setHeader('Cache-Control', 'no-cache')
    response.sendFile(page)
  })
}

/** Hashes of the scripts written inside the page, so the content policy can allow only those. */
export function inlineScriptHashes(folder: string) {
  const page = join(folder, 'index.html')
  if (!existsSync(page)) return []
  const scripts = readFileSync(page, 'utf8').matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)
  return [...scripts].map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`)
}
