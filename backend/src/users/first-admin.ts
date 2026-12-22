import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common'
import { hashPassword } from '../auth/passwords.js'
import { Settings } from '../settings.js'
import { PrismaService } from '../shared/prisma.service.js'

/** Creates the first administrator from the settings. Later changes to them have no effect. */
@Injectable()
export class FirstAdmin implements OnApplicationBootstrap {
  private readonly log = new Logger(FirstAdmin.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: Settings,
  ) {}

  async onApplicationBootstrap() {
    const { name, email, password } = this.settings.admin
    if (this.settings.demo.enabled || (await this.prisma.user.count()) > 0) return
    if (!email || !password) {
      this.log.warn('There are no users. Set ADMIN_EMAIL and ADMIN_PASSWORD to create the first administrator.')
      return
    }
    if (password.length < 12) throw new Error('ADMIN_PASSWORD must have at least 12 characters')
    await this.prisma.user.create({ data: { name, email, passwordHash: await hashPassword(password), role: 'ADMIN' } })
    this.log.log('First administrator created')
  }
}
