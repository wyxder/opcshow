/**
 * 模型密钥托管（design.md 2.1.3-(6) / 2.2.2-F）。
 *
 * 以 AES-256-GCM 加解密模型密钥，密钥由环境变量 MODEL_SECRET 派生（sha256）。
 * 写入后只返回 keyMask 与 hasKey，任何接口都不返回明文或密文。
 * MODEL_SECRET 缺失时抛 503 MODEL_SECRET_REQUIRED，不影响只读使用 env 模型。
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

function deriveKey() {
    const secret = process.env.MODEL_SECRET || ''
    if (!secret) return null
    return createHash('sha256').update(secret).digest()
}

export function hasModelSecret() {
    return Boolean(deriveKey())
}

function requireKey() {
    const key = deriveKey()
    if (!key) throw Object.assign(new Error('缺少 MODEL_SECRET 配置，暂时无法加密保存密钥'), { status: 503, code: 'MODEL_SECRET_REQUIRED' })
    return key
}

export function encryptKey(plain) {
    const key = requireKey()
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()
    return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`
}

export function decryptKey(cipherText) {
    const key = requireKey()
    const parts = String(cipherText).split(':')
    if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('不支持的密钥格式')
    const [, ivB, tagB, dataB] = parts
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivB, 'base64'))
    decipher.setAuthTag(Buffer.from(tagB, 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(dataB, 'base64')), decipher.final()]).toString('utf8')
}

/** 只展示首 3 末 4 的掩码，供列表展示。 */
export function maskKey(plain) {
    const s = String(plain ?? '')
    if (!s) return null
    if (s.length <= 8) return `••••${s.slice(-2)}`
    return `${s.slice(0, 3)}••••••••${s.slice(-4)}`
}