import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'
import { LoginRequest, SessionResponse, UserResponse } from './auth.dto.js'
import { Public, SignedInUser, type CurrentUser } from './auth.guard.js'
import { AuthService } from './auth.service.js'

@ApiTags('Session')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Sign in and get a token. */
  @Public()
  @HttpCode(200)
  @Post('login')
  login(@Body() request: LoginRequest, @Ip() address: string): Promise<SessionResponse> {
    return this.auth.login(request, address)
  }

  /** Current user. */
  @ApiBearerAuth()
  @Get('me')
  me(@SignedInUser() user: CurrentUser): UserResponse {
    return user
  }
}
