import {
  createParamDecorator,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import type { Request } from 'express'
import { ApiError, forbidden } from '../shared/api-error.js'
import { PrismaService } from '../shared/prisma.service.js'
import type { Role } from '../generated/prisma/enums.js'

export type CurrentUser = { id: number; name: string; email: string; role: Role }

const ACCESS = 'access'
/** Open to anyone, without signing in. */
export const Public = () => SetMetadata(ACCESS, 'public')
export const AdminOnly = () => SetMetadata(ACCESS, 'admin')

export const SignedInUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<{ user: CurrentUser }>().user,
)

/** Every route needs a session unless it says otherwise. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const access = this.reflector.getAllAndOverride<string>(ACCESS, [context.getHandler(), context.getClass()])
    if (access === 'public') return true

    const request = context.switchToHttp().getRequest<Request & { user: CurrentUser }>()
    request.user = await this.identify(request.header('Authorization'))
    if (access === 'admin' && request.user.role !== 'ADMIN') throw forbidden('forbidden')
    return true
  }

  private async identify(header: string | undefined): Promise<CurrentUser> {
    const token = header?.match(/^Bearer (\S+)$/i)?.[1]
    const payload = token && (await this.jwt.verifyAsync<{ sub: string }>(token).catch(() => null))
    // The token only says who it is. Role and access are read every time, so changes apply at once.
    const user =
      payload &&
      (await this.prisma.user.findUnique({
        where: { id: Number(payload.sub), active: true },
        select: { id: true, name: true, email: true, role: true },
      }))
    if (!user) throw new ApiError(401, ['unauthorized'])
    return user
  }
}
