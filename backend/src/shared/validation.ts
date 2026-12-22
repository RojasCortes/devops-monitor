import { applyDecorators, ValidationPipe, type PipeTransform } from '@nestjs/common'
import { Transform, Type } from 'class-transformer'
import {
  IsEmail,
  IsInt,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  type ValidationError,
} from 'class-validator'
import { ApiError, notFound } from './api-error.js'
import type { Message, MessageKey } from './messages.js'

// class-validator only carries text, so a message travels as "key|value|value".
const encode = (...message: Message) => message.join('|')
const decode = (text: string): Message => {
  const [key, ...values] = text.split('|')
  return [key as MessageKey, ...values]
}

export const message = { message: encode('invalid') }

const Trimmed = () => Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))

/** Required text, without the spaces around it. */
export const RequiredText = (max: number) =>
  applyDecorators(
    Trimmed(),
    IsString(message),
    MinLength(1, { message: encode('required') }),
    MaxLength(max, { message: encode('tooLong', max) }),
  )

export const LongText = (max: number) =>
  applyDecorators(Trimmed(), IsString(message), MaxLength(max, { message: encode('tooLong', max) }))

export const Email = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)),
    IsEmail({}, { message: encode('invalidEmail') }),
    MaxLength(254, { message: encode('tooLong', 254) }),
  )

export const NewPassword = () =>
  applyDecorators(IsString(message), Length(12, 64, { message: encode('passwordLength', 12, 64) }))

/** A field that may be left out, but not sent as null. */
export const Optional = () => ValidateIf((_, value) => value !== undefined)

/** A whole number, from JSON or from a query. */
export const IntBetween = (min: number, max: number) =>
  applyDecorators(
    IsInt(message),
    Min(min, { message: encode('between', min, max) }),
    Max(max, { message: encode('between', min, max) }),
  )

export class PageQuery {
  @Type(() => Number)
  @IsInt(message)
  @Min(0, message)
  @Max(100_000, message)
  page: number = 0

  @Type(() => Number)
  @IsInt(message)
  @Min(1, message)
  @Max(100, message)
  size: number = 20
}

export type Page<T> = { items: T[]; page: number; size: number; totalItems: number; totalPages: number }

export const toPage = <T>(items: T[], totalItems: number, { page, size }: PageQuery): Page<T> => ({
  items,
  page,
  size,
  totalItems,
  totalPages: Math.ceil(totalItems / size),
})

/** An id in the path. Anything that cannot be one simply does not exist. */
export const Id: PipeTransform<string, number> = {
  transform(value) {
    const id = Number(value)
    if (!/^\d{1,10}$/.test(value) || id > 2_147_483_647) throw notFound('notFound')
    return id
  },
}

export const validationPipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  exceptionFactory: (errors) => new ApiError(400, ['badRequest'], { fields: Object.fromEntries(errors.map(toField)) }),
})

function toField(error: ValidationError): [string, Message] {
  // The last failed rule is the first one written on the field.
  return [error.property, decode(Object.values(error.constraints ?? {}).at(-1) ?? 'invalid')]
}
