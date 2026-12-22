import { Injectable } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { ApiError } from '../shared/api-error.js'
import { PrismaService } from '../shared/prisma.service.js'
import type { LoginRequest, SessionResponse, UserResponse } from './auth.dto.js'
import { Attempts } from './attempts.js'
import { checkPassword } from './passwords.js'

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly attempts: Attempts,
  ) {}

  async login({ email, password }: LoginRequest, address: string): Promise<SessionResponse> {
    const key = `login ${email} ${address}`
    this.attempts.check(key)
    const user = await this.prisma.user.findUnique({ where: { email } })
    const correct = await checkPassword(password, user?.passwordHash)
    if (!user?.active || !correct) {
      this.attempts.count(key)
      throw new ApiError(401, ['badCredentials'])
    }
    this.attempts.reset(key)
    return this.openSession(user)
  }

  private async openSession({ id, name, email, role }: UserResponse): Promise<SessionResponse> {
    const accessToken = await this.jwt.signAsync({}, { subject: String(id) })
    return { accessToken, user: { id, name, email, role } }
  }
}
