import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
export const digest = value => createHash('sha256').update(value).digest('hex')
export const configured = hash => /^[a-f0-9]{32}:[a-f0-9]{64}$/.test(hash || '')
export const lifetime = 4 * 60 * 60
export const token = () => randomBytes(32).toString('hex')

async function key(password, salt) {
  return derive(password, Buffer.from(salt, 'hex'), 32, {
    N: 65536, r: 8, p: 2, maxmem: 128 * 1024 * 1024
  })
}

export async function verifier(password) {
  const salt = randomBytes(16).toString('hex')
  return salt + ':' + (await key(password, salt)).toString('hex')
}

export async function verify(password, hash) {
  if (!configured(hash) || typeof password !== 'string' || !password || password.length > 256) return false
  const [salt, expected] = hash.split(':')
  return timingSafeEqual(await key(password, salt), Buffer.from(expected, 'hex'))
}
