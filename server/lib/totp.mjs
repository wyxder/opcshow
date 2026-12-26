/**
 * TOTP 两步验证（RFC 6238，SHA-1 / 6 位 / 30 秒）与一次性恢复码。
 *
 * 零依赖实现：密钥只在服务端 users.json，登录时校验；恢复码只存 SHA-256，
 * 明文仅在启用 / 重置时返回一次。时间窗口 ±1 步，容忍本机与验证器的轻微时钟漂移。
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const PERIOD_MS = 30_000
const DIGITS = 6

export function base32Encode(buffer) {
  let bits = 0
  let value = 0
  let out = ''
  for (const byte of buffer) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31]
  return out
}

export function base32Decode(input) {
  const clean = String(input ?? '').toUpperCase().replace(/[^A-Z2-7]/g, '')
  let bits = 0
  let value = 0
  const out = []
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch)
    if (idx === -1) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

/** 生成 20 字节（160 bit）随机密钥，与主流验证器兼容。 */
export function generateTotpSecret() {
  return base32Encode(randomBytes(20))
}

export function totpCode(secret, at = Date.now()) {
  const counter = Math.floor(at / 1000 / 30)
  const buf = Buffer.alloc(8)
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0)
  buf.writeUInt32BE(counter >>> 0, 4)
  const hmac = createHmac('sha1', base32Decode(secret)).update(buf).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const binary = ((hmac[offset] & 0x7f) << 24) | ((hmac[offset + 1] & 0xff) << 16) | ((hmac[offset + 2] & 0xff) << 8) | (hmac[offset + 3] & 0xff)
  return String(binary % 10 ** DIGITS).padStart(DIGITS, '0')
}

export function verifyTotp(secret, code, at = Date.now()) {
  const value = String(code ?? '').replace(/\s+/g, '')
  if (!new RegExp(`^\\d{${DIGITS}}$`).test(value)) return false
  for (let step = -1; step <= 1; step += 1) {
    const expected = Buffer.from(totpCode(secret, at + step * PERIOD_MS))
    const actual = Buffer.from(value)
    if (expected.length === actual.length && timingSafeEqual(expected, actual)) return true
  }
  return false
}

export function totpUri({ secret, account, issuer = 'WYX.SPACE' }) {
  const label = `${issuer}:${account}`
  const params = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: String(DIGITS), period: String(PERIOD_MS / 1000) })
  return `otpauth://totp/${encodeURIComponent(label)}?${params.toString()}`
}

/** 8 个 5+5 位十六进制恢复码，方便抄写；返回明文和哈希两套。 */
export function generateRecoveryCodes(count = 8) {
  const codes = Array.from({ length: count }, () => {
    const raw = randomBytes(5).toString('hex').toUpperCase()
    return `${raw.slice(0, 5)}-${raw.slice(5)}`
  })
  return { codes, hashes: codes.map(hashRecoveryCode) }
}

export function normalizeRecoveryCode(code) {
  return String(code ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase()
}

export function hashRecoveryCode(code) {
  return createHash('sha256').update(normalizeRecoveryCode(code)).digest('hex')
}

/** 返回命中的恢复码下标；未命中返回 -1。 */
export function matchRecoveryCode(hashes, code) {
  const target = hashRecoveryCode(code)
  return (hashes ?? []).findIndex((hash) => {
    if (typeof hash !== 'string' || hash.length !== target.length) return false
    return timingSafeEqual(Buffer.from(hash), Buffer.from(target))
  })
}