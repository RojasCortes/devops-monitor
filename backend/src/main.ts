import { config } from 'dotenv'
import { expand } from 'dotenv-expand'
import { createApp } from './app.js'
import { Worker } from './checks/worker.js'
import { ChecksMetrics } from './metrics/metrics.js'
import { serveMetrics } from './metrics/server.js'
import { Settings } from './settings.js'

// Local development reads the project's .env. Real environment variables take precedence over it.
expand(config({ path: '../.env', quiet: true }))

const settings = new Settings(process.env)
const app = await createApp(settings)
await app.listen(settings.port)

const metrics = app.get(ChecksMetrics)
metrics.collectProcess()
await serveMetrics(metrics, settings.metricsPort)
// Last, because the demo monitors services that this same server answers.
if (settings.checksEnabled) app.get(Worker).start()
