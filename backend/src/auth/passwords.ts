import { hash, verify } from '@node-rs/argon2'

// The library's defaults: Argon2id with the parameters OWASP recommends.
export const hashPassword = (password: string) => hash(password)

let unknownUser: Promise<string> | undefined

/** Takes the same time whether the account exists or not, so the answer does not reveal it. */
export async function checkPassword(password: string, passwordHash: string | undefined) {
  unknownUser ??= hash('no account uses this password')
  const matches = await verify(passwordHash ?? (await unknownUser), password)
  return matches && passwordHash !== undefined
}
