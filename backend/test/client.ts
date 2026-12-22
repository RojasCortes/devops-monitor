import type { NestExpressApplication } from '@nestjs/platform-express'
import { JwtService } from '@nestjs/jwt'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { Attempts } from '../src/auth/attempts.js'
import { ChecksService } from '../src/checks/checks.service.js'
import type { Prisma } from '../src/generated/prisma/client.js'
import type { Role } from '../src/generated/prisma/enums.js'
import { Settings } from '../src/settings.js'
import { PrismaService } from '../src/shared/prisma.service.js'

type Person = { id: number; name: string; email: string; token: string }

/** The whole API on a real PostgreSQL. Each suite starts with empty tables; run them one at a time. */
export class TestApi {
  private constructor(
    readonly app: NestExpressApplication,
    readonly prisma: PrismaService,
  ) {}

  static settings(env: Record<string, string> = {}) {
    return new Settings({
      DATABASE_URL: process.env.TEST_DATABASE_URL,
      // The services of the tests run on this computer.
      ALLOW_PRIVATE_TARGETS: 'true',
      JWT_SECRET: 'only-for-tests-only-for-tests-only-for-tests',
      ...env,
    })
  }

  static async start(env?: Record<string, string>, webFolder?: string) {
    const app = await createApp(TestApi.settings(env), webFolder)
    try {
      await app.init()
    } catch (error) {
      await app.close()
      throw error
    }
    return new TestApi(app, app.get(PrismaService))
  }

  stop = () => this.app.close()

  async clear() {
    this.app.get(Attempts).clear()
    await this.prisma.$executeRaw`truncate users, services, pipelines, channels, notifications, demo_data restart identity cascade`
  }

  async person(name: string, role: Role = 'VIEWER'): Promise<Person> {
    const email = `${name.toLowerCase()}@example.com`
    const { id } = await this.prisma.user.create({ data: { name, email, role, passwordHash: 'x' } })
    return { id, name, email, token: await this.app.get(JwtService).signAsync({}, { subject: String(id) }) }
  }

  /** A service at `url`, checked only when a test asks for it. */
  service(url: string, data: Partial<Prisma.ServiceUncheckedCreateInput> = {}) {
    const nextCheckAt = new Date(Date.now() + 3_600_000)
    return this.prisma.service.create({ data: { name: 'Shop', url, failureThreshold: 1, nextCheckAt, ...data } })
  }

  /** Runs a check of the service as it is now. */
  async check(id: number) {
    return this.app.get(ChecksService).run(await this.prisma.service.findUniqueOrThrow({ where: { id } }))
  }

  as(person?: Person, headers: Record<string, string> = {}) {
    const send = (method: 'get' | 'post' | 'patch' | 'delete') => (path: string, body?: object) => {
      const call = request(this.app.getHttpServer())[method](`/api${path}`).set(headers)
      if (person) call.set('Authorization', `Bearer ${person.token}`)
      return body ? call.send(body) : call
    }
    return { get: send('get'), post: send('post'), patch: send('patch'), delete: send('delete') }
  }
}
