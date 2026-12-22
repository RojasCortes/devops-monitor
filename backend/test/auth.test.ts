import { afterAll, beforeAll, beforeEach, expect, test } from '@jest/globals'
import { JwtService } from '@nestjs/jwt'
import { TestApi } from './client.js'

let api: TestApi
beforeAll(async () => { api = await TestApi.start() })
beforeEach(() => api.clear())
afterAll(() => api.stop())

const account = { name: 'Ana', email: 'Ana@Example.com', password: 'a long password', role: 'VIEWER' }

test('an administrator creates an account, which can then sign in', async () => {
  const admin = await api.person('Root', 'ADMIN')
  const created = (await api.as(admin).post('/users', account).expect(201)).body
  expect(created).toMatchObject({ name: 'Ana', email: 'ana@example.com', role: 'VIEWER', active: true })
  const { body } = await api.as().post('/auth/login', { email: 'ANA@example.com', password: account.password }).expect(200)
  const me = await api.as(undefined, { Authorization: `Bearer ${body.accessToken}` }).get('/auth/me').expect(200)
  expect(me.body).toEqual({ id: created.id, name: 'Ana', email: 'ana@example.com', role: 'VIEWER' })
  expect((await api.prisma.user.findUniqueOrThrow({ where: { id: created.id } })).passwordHash).toMatch(/^\$argon2id\$/)
})

test('nobody can create their own account', async () => {
  await api.as().post('/users', account).expect(401)
  await api.as(await api.person('Bea')).post('/users', account).expect(403)
})

test('explains invalid fields in the requested language', async () => {
  const { body } = await api
    .as(await api.person('Root', 'ADMIN'), { 'Accept-Language': 'es' })
    .post('/users', { name: '  ', email: 'nope', password: 'short', role: 'VIEWER' })
    .expect(400)
    .expect('Content-Type', /problem\+json/)
  expect(body.errors).toEqual({
    name: 'Este campo es obligatorio',
    email: 'Escribe un correo válido',
    password: 'Usa entre 12 y 64 caracteres',
  })
})

test('refuses a repeated email', async () => {
  await api.person('Ana')
  const { body } = await api.as(await api.person('Root', 'ADMIN')).post('/users', account).expect(409)
  expect(body.errors.email).toBe('There is already an account with this email')
})

test('a wrong password and an unknown email look the same, and repeated failures are blocked', async () => {
  await api.as(await api.person('Root', 'ADMIN')).post('/users', { ...account, email: 'bea@example.com' }).expect(201)
  const wrong = await api.as().post('/auth/login', { email: 'bea@example.com', password: 'wrong' }).expect(401)
  const unknown = await api.as().post('/auth/login', { email: 'nobody@example.com', password: 'wrong' }).expect(401)
  expect(wrong.body).toEqual(unknown.body)
  for (let i = 0; i < 4; i++) await api.as().post('/auth/login', { email: 'bea@example.com', password: 'wrong' }).expect(401)
  const blocked = await api.as().post('/auth/login', { email: 'bea@example.com', password: account.password }).expect(429)
  expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0)
})

test('rejects missing, altered, foreign and expired tokens', async () => {
  const ana = await api.person('Ana')
  const jwt = new JwtService()
  const secret = TestApi.settings().jwtSecret
  const sign = (options: object, key = secret) => jwt.signAsync({}, { subject: String(ana.id), secret: key, issuer: 'devops-monitor', expiresIn: '1h', ...options })
  for (const token of ['', 'nonsense', `${ana.token}x`, await sign({}, 'x'.repeat(40)), await sign({ issuer: 'other' }), await sign({ expiresIn: -10 })]) {
    await api.as({ ...ana, token }).get('/auth/me').expect(401)
  }
  await api.as({ ...ana, token: await sign({}) }).get('/auth/me').expect(200)
})

test('losing access applies to sessions already open', async () => {
  const [admin, ana] = [await api.person('Root', 'ADMIN'), await api.person('Ana')]
  await api.as(admin).patch(`/users/${ana.id}`, { active: false }).expect(200)
  await api.as(ana).get('/auth/me').expect(401)
})

test('only administrators manage accounts, and not their own', async () => {
  const [admin, ana] = [await api.person('Root', 'ADMIN'), await api.person('Ana')]
  await api.as(ana).get('/users').expect(403)
  await api.as(ana).patch(`/users/${ana.id}`, { role: 'ADMIN' }).expect(403)
  await api.as(admin).patch(`/users/${admin.id}`, { role: 'VIEWER' }).expect(409)
  await api.as(admin).patch(`/users/${ana.id}`, { role: 'ADMIN' }).expect(200)
  const { body } = await api.as(ana).get('/users').expect(200)
  expect(body).toHaveLength(2)
  expect(JSON.stringify(body)).not.toMatch(/password/i)
})

test('answers broken requests and unknown routes as problems', async () => {
  const ana = await api.person('Ana')
  await api.as(ana).get('/nothing').expect(404).expect('Content-Type', /problem\+json/)
  await api.as(ana, { 'Content-Type': 'application/json' }).post('/services').send('{"name":').expect(400)
  await api.as(ana).get('/services/abc').expect(404)
  await api.as(ana).get('/services/99999999999').expect(404)
})
