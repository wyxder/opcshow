/**
 * 外部集成配置（SMTP / GitHub / 微信公众号 / CDN / GitHub OAuth）。
 *
 * 设计目标：后台不再把「外部依赖」写成永久不可用，而是提供真实配置入口；
 * 配置完整后能力清单 available=true，保存的密钥使用 MODEL_SECRET 派生的
 * AES-256-GCM 加密（复用 secrets.mjs），读取接口只返回 hasXxx，不返回明文。
 */
import { getStores } from './store.mjs'
import { decryptKey, encryptKey, hasModelSecret } from './secrets.mjs'
import { env } from './env.mjs'

const now = () => new Date().toISOString()
const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const int = (v, fallback) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback
}

/** 敏感字段：patch 字段名 -> 存储密文字段名 */
const SECRET_FIELDS = {
  smtp: [['password', 'passCipher']],
  github: [['token', 'tokenCipher']],
  wechat: [['appSecret', 'appSecretCipher']],
  cdn: [['token', 'tokenCipher']],
  oauthGithub: [['clientSecret', 'clientSecretCipher']],
}

function putSecret(target, patch, field, cipherField) {
  const value = patch[field]
  if (value === undefined) return
  if (value === '') {
    delete target[cipherField]
    return
  }
  if (!hasModelSecret()) {
    throw Object.assign(new Error('缺少 MODEL_SECRET 配置，暂时无法加密保存集成密钥'), { status: 503, code: 'MODEL_SECRET_REQUIRED' })
  }
  target[cipherField] = encryptKey(String(value))
}

export const DEFAULT_UPLOAD_RULES = {
  maxBytes: env.upload.maxBytes,
  allowedExt: [...env.upload.allowedExt],
}

export async function getUploadRules() {
  const data = await (await getStores()).settings.read()
  const raw = data.uploadRules ?? {}
  const maxBytes = int(raw.maxBytes, DEFAULT_UPLOAD_RULES.maxBytes)
  const allowedExt = Array.isArray(raw.allowedExt) && raw.allowedExt.length
    ? raw.allowedExt.map((x) => String(x).trim().replace(/^\./, '').toLowerCase()).filter(Boolean)
    : DEFAULT_UPLOAD_RULES.allowedExt
  return { maxBytes, allowedExt, source: raw.maxBytes || raw.allowedExt ? 'admin' : 'env' }
}

export async function saveUploadRules(patch) {
  const { settings } = await getStores()
  const maxBytes = int(patch.maxBytes, DEFAULT_UPLOAD_RULES.maxBytes)
  if (maxBytes < 1024 || maxBytes > 2 * 1024 * 1024 * 1024) {
    throw Object.assign(new Error('单文件上限需在 1 KB 到 2 GB 之间'), { status: 422, code: 'INVALID_UPLOAD_LIMIT' })
  }
  const allowedExt = (Array.isArray(patch.allowedExt) ? patch.allowedExt : [])
    .map((x) => String(x).trim().replace(/^\./, '').toLowerCase())
    .filter((x) => /^[a-z0-9]{1,12}$/.test(x))
  if (!allowedExt.length) throw Object.assign(new Error('允许类型至少保留一项'), { status: 422, code: 'INVALID_UPLOAD_EXT' })
  await settings.update((d) => {
    d.uploadRules = { maxBytes, allowedExt, updatedAt: now() }
    d.updatedAt = now()
  })
  return getUploadRules()
}

function publicSmtp(raw) {
  const r = raw ?? {}
  return {
    enabled: r.enabled === true,
    host: str(r.host, 200),
    port: int(r.port, 465),
    secure: r.secure !== false,
    user: str(r.user, 200),
    from: str(r.from, 200),
    to: str(r.to, 200),
    hasPassword: Boolean(r.passCipher),
    updatedAt: r.updatedAt ?? null,
    ready: Boolean(r.enabled && r.host && r.from && r.passCipher && hasModelSecret()),
  }
}

function publicGithub(raw) {
  const r = raw ?? {}
  return {
    enabled: r.enabled === true,
    owner: str(r.owner, 100),
    repo: str(r.repo, 100),
    branch: str(r.branch, 100) || 'main',
    path: str(r.path, 200) || 'README.md',
    hasToken: Boolean(r.tokenCipher),
    updatedAt: r.updatedAt ?? null,
    ready: Boolean(r.enabled && r.owner && r.repo && r.tokenCipher && hasModelSecret()),
  }
}

function publicWechat(raw) {
  const r = raw ?? {}
  return {
    enabled: r.enabled === true,
    appId: str(r.appId, 100),
    thumbMediaId: str(r.thumbMediaId, 200),
    hasSecret: Boolean(r.appSecretCipher),
    updatedAt: r.updatedAt ?? null,
    ready: Boolean(r.enabled && r.appId && r.appSecretCipher && hasModelSecret()),
  }
}

function publicCdn(raw) {
  const r = raw ?? {}
  const provider = ['cloudflare', 'generic'].includes(r.provider) ? r.provider : 'cloudflare'
  return {
    enabled: r.enabled === true,
    provider,
    zoneId: str(r.zoneId, 120),
    endpoint: str(r.endpoint, 300),
    hasToken: Boolean(r.tokenCipher),
    updatedAt: r.updatedAt ?? null,
    ready: Boolean(
      r.enabled &&
        r.tokenCipher &&
        hasModelSecret() &&
        (provider === 'cloudflare' ? Boolean(r.zoneId) : Boolean(r.endpoint)),
    ),
  }
}

function publicOauthGithub(raw) {
  const r = raw ?? {}
  return {
    enabled: r.enabled === true,
    clientId: str(r.clientId, 200),
    callbackUrl: str(r.callbackUrl, 300),
    hasSecret: Boolean(r.clientSecretCipher),
    updatedAt: r.updatedAt ?? null,
    ready: Boolean(r.enabled && r.clientId && r.clientSecretCipher && hasModelSecret()),
  }
}

export async function getIntegrations() {
  const data = await (await getStores()).settings.read()
  const i = data.integrations ?? {}
  return {
    smtp: publicSmtp(i.smtp),
    github: publicGithub(i.github),
    wechat: publicWechat(i.wechat),
    cdn: publicCdn(i.cdn),
    oauth: { github: publicOauthGithub(i.oauth?.github) },
    ai: {
      resumeSummary: i.ai?.resumeSummary !== false,
      moderation: i.ai?.moderation === true,
      updatedAt: i.ai?.updatedAt ?? null,
    },
    uploadRules: await getUploadRules(),
  }
}

/** 保存某类集成配置；密码/token 等字段只在 patch 中出现时更新。 */
export async function saveIntegration(kind, patch) {
  const { settings } = await getStores()
  const body = patch && typeof patch === 'object' ? patch : {}
  await settings.update((d) => {
    d.integrations ??= {}
    const box = d.integrations
    const stamp = now()
    if (kind === 'smtp') {
      const target = (box.smtp ??= {})
      if (body.enabled !== undefined) target.enabled = body.enabled === true
      if (body.host !== undefined) target.host = str(body.host, 200)
      if (body.port !== undefined) target.port = int(body.port, 465)
      if (body.secure !== undefined) target.secure = body.secure !== false
      if (body.user !== undefined) target.user = str(body.user, 200)
      if (body.from !== undefined) target.from = str(body.from, 200)
      if (body.to !== undefined) target.to = str(body.to, 200)
      putSecret(target, body, 'password', 'passCipher')
      target.updatedAt = stamp
    } else if (kind === 'github') {
      const target = (box.github ??= {})
      if (body.enabled !== undefined) target.enabled = body.enabled === true
      if (body.owner !== undefined) target.owner = str(body.owner, 100)
      if (body.repo !== undefined) target.repo = str(body.repo, 100)
      if (body.branch !== undefined) target.branch = str(body.branch, 100) || 'main'
      if (body.path !== undefined) target.path = str(body.path, 200) || 'README.md'
      putSecret(target, body, 'token', 'tokenCipher')
      target.updatedAt = stamp
    } else if (kind === 'wechat') {
      const target = (box.wechat ??= {})
      if (body.enabled !== undefined) target.enabled = body.enabled === true
      if (body.appId !== undefined) target.appId = str(body.appId, 100)
      if (body.thumbMediaId !== undefined) target.thumbMediaId = str(body.thumbMediaId, 200)
      putSecret(target, body, 'appSecret', 'appSecretCipher')
      target.updatedAt = stamp
    } else if (kind === 'cdn') {
      const target = (box.cdn ??= {})
      if (body.enabled !== undefined) target.enabled = body.enabled === true
      if (body.provider !== undefined) target.provider = body.provider === 'generic' ? 'generic' : 'cloudflare'
      if (body.zoneId !== undefined) target.zoneId = str(body.zoneId, 120)
      if (body.endpoint !== undefined) target.endpoint = str(body.endpoint, 300)
      putSecret(target, body, 'token', 'tokenCipher')
      target.updatedAt = stamp
    } else if (kind === 'oauth') {
      const target = (box.oauth ??= {})
      const gh = (target.github ??= {})
      if (body.github && typeof body.github === 'object') {
        const g = body.github
        if (g.enabled !== undefined) gh.enabled = g.enabled === true
        if (g.clientId !== undefined) gh.clientId = str(g.clientId, 200)
        if (g.callbackUrl !== undefined) gh.callbackUrl = str(g.callbackUrl, 300)
        putSecret(gh, g, 'clientSecret', 'clientSecretCipher')
      }
      gh.updatedAt = stamp
    } else if (kind === 'ai') {
      const target = (box.ai ??= {})
      if (body.resumeSummary !== undefined) target.resumeSummary = body.resumeSummary !== false
      if (body.moderation !== undefined) target.moderation = body.moderation === true
      target.updatedAt = stamp
    } else {
      throw Object.assign(new Error(`未知的集成类型：${kind}`), { status: 404, code: 'UNKNOWN_INTEGRATION' })
    }
    d.updatedAt = stamp
  })
  return getIntegrations()
}

/** 读取解密后的密钥；调用方必须先把 ready 判断做好，避免把错误当配置缺失。 */
export async function integrationSecret(kind, field) {
  const data = await (await getStores()).settings.read()
  const box = data.integrations ?? {}
  const map = {
    smtp: ['smtp', 'passCipher'],
    github: ['github', 'tokenCipher'],
    wechat: ['wechat', 'appSecretCipher'],
    cdn: ['cdn', 'tokenCipher'],
    oauthGithub: ['oauth', 'github', 'clientSecretCipher'],
  }
  const path = map[kind]
  if (!path) return null
  let node = box
  for (const key of path.slice(0, -1)) node = node?.[key]
  const cipher = node?.[path[path.length - 1]]
  if (!cipher) return null
  return decryptKey(cipher)
}