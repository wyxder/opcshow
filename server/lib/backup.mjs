import { createCipheriv, createDecipheriv, randomBytes, scryptSync, createHash } from 'node:crypto'
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { env } from './env.mjs'
import { validateSnapshot, restoreSnapshot } from './store.mjs'

const hash = (value) => createHash('sha256').update(value).digest('hex')
const key = (salt) => {
  const secret = process.env.BACKUP_KEY || ''
  if (secret.length < 32) throw Object.assign(new Error('灾备需要配置至少 32 字符的 BACKUP_KEY，并离机保管'), { status: 503, code: 'BACKUP_KEY_REQUIRED' })
  return scryptSync(secret, salt, 32)
}
export async function encodeBackup(backup) {
  if (!backup.snapshot.__meta.includeSensitive) return backup
  const files = []
  for (const item of backup.snapshot.files?.files ?? []) {
    if (!item.storageKey || item.status === 'deleted') continue
    if (basename(item.storageKey) !== item.storageKey) throw new Error('Invalid storage key')
    const bytes = await readFile(join(env.dataDir, 'uploads', item.storageKey))
    files.push({ key: item.storageKey, sha256: hash(bytes), data: bytes.toString('base64') })
  }
  const salt = randomBytes(16), iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(salt), iv)
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify({ ...backup, assets: files })), cipher.final()])
  return { schemaVersion: 2, encrypted: true, createdAt: backup.createdAt, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: ciphertext.toString('base64') }
}
export function decodeBackup(raw) {
  if (!raw.encrypted) return raw
  const decipher = createDecipheriv('aes-256-gcm', key(Buffer.from(raw.salt, 'base64')), Buffer.from(raw.iv, 'base64'))
  decipher.setAuthTag(Buffer.from(raw.tag, 'base64'))
  const data = JSON.parse(Buffer.concat([decipher.update(Buffer.from(raw.data, 'base64')), decipher.final()]).toString('utf8'))
  for (const asset of data.assets ?? []) {
    if (basename(asset.key) !== asset.key || hash(Buffer.from(asset.data, 'base64')) !== asset.sha256) throw Object.assign(new Error('备份文件校验失败'), { status: 422, code: 'BACKUP_INVALID' })
  }
  return data
}
export async function restoreAssets(backup) {
  await mkdir(join(env.dataDir, 'uploads'), { recursive: true })
  for (const asset of backup.assets ?? []) await writeFile(join(env.dataDir, 'uploads', asset.key), Buffer.from(asset.data, 'base64'))
}

export async function restoreBackup(backup) {
  validateSnapshot(backup.snapshot)
  const assets = backup.assets ?? []
  for (const item of backup.snapshot.files?.files ?? []) {
    if (item.storageKey && item.status !== 'deleted' && !assets.some((a) => a.key === item.storageKey)) throw Object.assign(new Error('快照缺少文件实体'), { status: 422, code: 'BACKUP_ASSET_MISSING' })
  }
  const previous = new Map()
  for (const asset of assets) {
    if (basename(asset.key) !== asset.key || hash(Buffer.from(asset.data, 'base64')) !== asset.sha256) throw Object.assign(new Error('文件校验失败'), { status: 422, code: 'BACKUP_INVALID' })
    const path = join(env.dataDir, 'uploads', asset.key)
    previous.set(path, await readFile(path).catch((e) => { if (e.code === 'ENOENT') return null; throw e }))
  }
  try {
    await restoreAssets(backup)
    await restoreSnapshot(backup.snapshot)
  } catch (error) {
    for (const [path, bytes] of previous) { if (bytes === null) await rm(path, { force: true }); else await writeFile(path, bytes) }
    throw error
  }
}
