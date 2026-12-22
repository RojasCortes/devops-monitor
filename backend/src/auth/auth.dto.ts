import { IsString, MaxLength } from 'class-validator'
import { Role } from '../generated/prisma/enums.js'
import { Email, message } from '../shared/validation.js'

export class LoginRequest {
  @Email()
  email: string

  @IsString(message)
  @MaxLength(64, message)
  password: string
}

export class UserResponse {
  id: number
  name: string
  email: string
  role: Role
}

export class SessionResponse {
  accessToken: string
  user: UserResponse
}
