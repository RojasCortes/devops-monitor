import { Injectable, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common'
import { PrismaPg } from '@prisma/adapter-pg'
import { Prisma, PrismaClient } from '../generated/prisma/client.js'
import { Settings } from '../settings.js'

export type Transaction = Prisma.TransactionClient

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  constructor(settings: Settings) {
    super({
      // Report an outage in seconds instead of leaving people waiting.
      adapter: new PrismaPg({ connectionString: settings.databaseUrl, connectionTimeoutMillis: 5000 }),
    })
  }

  async onModuleInit() {
    await this.$connect()
  }

  // The last step of a shutdown, after the requests and the checks that were running have finished.
  async onApplicationShutdown() {
    await this.$disconnect()
  }
}

export const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
