import { ConsoleLogger } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import helmet from 'helmet'
import { join } from 'node:path'
import { AppModule } from './app.module.js'
import { ChecksMetrics } from './metrics/metrics.js'
import { measureRequests } from './metrics/server.js'
import { Settings } from './settings.js'
import { ProblemFilter } from './shared/problem.filter.js'
import { validationPipe } from './shared/validation.js'
import { inlineScriptHashes, serveWebClient } from './web-client.js'

export async function createApp(settings: Settings, webFolder = join(import.meta.dirname, '../public')) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.with(settings), {
    // Jest sets NODE_ENV to test.
    logger:
      process.env.NODE_ENV !== 'test' &&
      // In production, one JSON object per line, for the tool that collects the logs.
      new ConsoleLogger({ json: process.env.NODE_ENV === 'production', logLevels: ['log', 'warn', 'error'] }),
    // The signature of GitHub's events covers the exact bytes.
    rawBody: true,
    abortOnError: false,
  })
  // The events of GitHub can be larger than the 100 KB of Express.
  app.useBodyParser('json', { limit: '1mb' })
  app.set('trust proxy', settings.proxyHops)
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          scriptSrc: ["'self'", ...inlineScriptHashes(webFolder)],
          fontSrc: ["'self'", 'data:'],
          // The server also runs without HTTPS, on localhost.
          upgradeInsecureRequests: null,
        },
      },
    }),
  )
  app.use(measureRequests(app.get(ChecksMetrics)))
  app.setGlobalPrefix('api')
  app.useGlobalPipes(validationPipe)
  app.useGlobalFilters(new ProblemFilter())
  app.enableShutdownHooks()

  const api = new DocumentBuilder().setTitle('DevOps Monitor API').setVersion('0.1.0').addBearerAuth().build()
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, api))
  serveWebClient(app, webFolder)
  return app
}
