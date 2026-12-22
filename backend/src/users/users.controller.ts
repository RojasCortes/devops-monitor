import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { IsBoolean, IsEnum } from 'class-validator'
import { UserResponse } from '../auth/auth.dto.js'
import { AdminOnly, SignedInUser, type CurrentUser } from '../auth/auth.guard.js'
import { hashPassword } from '../auth/passwords.js'
import { Role } from '../generated/prisma/enums.js'
import { Settings } from '../settings.js'
import { conflict, fieldError, forbidden, notFound } from '../shared/api-error.js'
import { isUniqueViolation, PrismaService } from '../shared/prisma.service.js'
import { Email, Id, message, NewPassword, Optional, RequiredText } from '../shared/validation.js'

export class AccountResponse extends UserResponse {
  active: boolean
  createdAt: Date
}

export class CreateAccountRequest {
  @RequiredText(80)
  name: string

  @Email()
  email: string

  /** Between 12 and 64 characters. */
  @NewPassword()
  password: string

  @IsEnum(Role, message)
  role: Role
}

export class UpdateAccountRequest {
  @Optional()
  @IsEnum(Role, message)
  role?: Role

  @Optional()
  @IsBoolean(message)
  active?: boolean
}

const account = { id: true, name: true, email: true, role: true, active: true, createdAt: true } as const

@ApiTags('Users')
@ApiBearerAuth()
@AdminOnly()
@Controller('users')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: Settings,
  ) {}

  /** List accounts. Administrators only. */
  @Get()
  list(): Promise<AccountResponse[]> {
    return this.prisma.user.findMany({ select: account, orderBy: [{ name: 'asc' }, { id: 'asc' }] })
  }

  /** Create an account. Administrators only: nobody can sign up by themselves. */
  @Post()
  async create(@Body() { name, email, password, role }: CreateAccountRequest): Promise<AccountResponse> {
    if (this.settings.demo.enabled) throw forbidden('demoAccounts')
    const passwordHash = await hashPassword(password)
    try {
      return await this.prisma.user.create({ data: { name, email, role, passwordHash }, select: account })
    } catch (error) {
      if (isUniqueViolation(error)) throw fieldError(409, 'email', 'emailTaken')
      throw error
    }
  }

  /** Change an account's role or access. Administrators only. */
  @Patch(':id')
  async update(
    @SignedInUser() user: CurrentUser,
    @Param('id', Id) id: number,
    @Body() { role, active }: UpdateAccountRequest,
  ): Promise<AccountResponse> {
    if (this.settings.demo.enabled) throw forbidden('demoAccounts')
    // So nobody locks themselves out by mistake.
    if (id === user.id) throw conflict('ownAccount')
    if (!(await this.prisma.user.findUnique({ where: { id } }))) throw notFound('userNotFound')
    return this.prisma.user.update({ where: { id }, data: { role, active }, select: account })
  }
}
