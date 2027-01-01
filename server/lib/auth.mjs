/**
 * 鉴权与会话（fx.md B-02）。
 *
 * · 密码 scrypt 加盐，哈希只存服务端
 * · 会话 ID 随机、HttpOnly Cookie、SameSite=Lax、HTTPS 下 Secure
 * · RBAC：admin 可写全部；editor 可写内容/审核，不能改系统设置与 AI 密钥
 * · 登录失败限流、所有写操作写审计日志
 */
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { env } from './env.mjs'
import { getStores } from './store.mjs'
import { clientIp, parseCookies, rateLimit, sha256 } from './http.mjs'
import { permissionsOf, isRole } from './rbac.mjs'
import { matchRecoveryCode, verifyTotp } from './totp.mjs'

export const SESSION_COOKIE = 'wyx_session'

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string' || !stored.includes(':')) return false
  const [salt, hash] = stored.split(':')
  const candidate = scryptSync(password, salt, 64)
  const expected = Buffer.from(hash, 'hex')
  if (candidate.length !== expected.length) return false
  return timingSafeEqual(candidate, expected)
}

export async function ensureUsers() {
  const store = (await getStores()).users
  return store.update((data) => {
    if (data.users.length) return
    data.users = [
      { id: 'u_admin', user: env.adminUser, role: 'admin', passwordHash: hashPassword(env.adminPass), createdAt: new Date().toISOString() },
      { id: 'u_editor', user: env.editorUser, role: 'editor', passwordHash: hashPassword(env.editorPass), createdAt: new Date().toISOString() },
    ]
  })
}

export async function audit(actor, action, target, before, after) {
  const store = (await getStores()).audit
  await store.update((data) => {
    data.logs.unshift({
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      actor: actor ?? 'anonymous',
      action,
      target,
      before: before ?? null,
      after: after ?? null,
      ts: new Date().toISOString(),
    })
    data.logs = data.logs.slice(0, 2000)
  })
}

function cookie(value, maxAgeMs) {
  // BE-03：HTTPS 下用 __Host- 前缀（强制 Secure + Path=/ + 无 Domain）
  const name = env.cookieSecure ? `__Host-${SESSION_COOKIE}` : SESSION_COOKIE
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${Math.floor(maxAgeMs / 1000)}`]
  if (env.cookieSecure) parts.push('Secure')
  return parts.join('; ')
}

/** 同时清掉两种命名（数组形式，避免多个 Set-Cookie 被合并成一个） */
export const clearCookie = () => [
  `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
  `__Host-${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0`,
]

const sessionKey = (sid) => sha256(sid)

async function readSid(req) {
  const jar = parseCookies(req)
  return jar[`__Host-${SESSION_COOKIE}`] ?? jar[SESSION_COOKIE] ?? ''
}

function sameDigest(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const left = Buffer.from(a, 'hex')
  const right = Buffer.from(b, 'hex')
  return left.length === right.length && timingSafeEqual(left, right)
}

/** Bearer API 令牌：只比对 hash，不落明文；每次请求校验撤销状态。 */
async function tokenSession(req) {
  const header = String(req.headers.authorization ?? '')
  const matched = /^Bearer\s+(.+)$/i.exec(header.trim())
  if (!matched) return null
  const raw = matched[1].trim()
  if (raw.length < 20 || raw.length > 200) return null
  const digest = sha256(raw)
  const { settings } = await getStores()
  const data = await settings.read()
  const token = (data.tokens ?? []).find((item) => item && !item.revoked && sameDigest(item.hash, digest))
  if (!token) return null
  if (!token.expiresAt || new Date(token.expiresAt).getTime() <= Date.now() || !token.ownerId) return null
  const owner = (await (await getStores()).users.read()).users.find((u) => u.id === token.ownerId)
  if (!owner || owner.active === false || (owner.authVersion ?? 0) !== (token.authVersion ?? 0)) return null
  const now = Date.now()
  if (!token.lastUsedAt || now - new Date(token.lastUsedAt).getTime() > 60 * 1000) {
    await settings.update((d) => {
      const hit = (d.tokens ?? []).find((item) => item.id === token.id && !item.revoked)
      if (hit) hit.lastUsedAt = new Date(now).toISOString()
    })
  }
  const role = isRole(owner.role) ? owner.role : isRole(token.role) ? token.role : 'admin'
  return {
    mode: 'token',
    user: token.name || `api:${token.id}`,
    userId: owner.id,
    role,
    permissions: permissionsOf(role),
    expiresAt: null,
    tokenId: token.id,
  }
}

export async function login({ user, password, totp }, req) {
  const ip = clientIp(req)
  const limit = rateLimit(`login:${ip}`, 8, 10 * 60 * 1000)
  if (!limit.ok) throw Object.assign(new Error('尝试次数过多，请稍后再试'), { status: 429, code: 'RATE_LIMITED' })

  const { users, sessions } = await getStores()
  const data = await users.read()
  const account = data.users.find((u) => u.user === user)
  if (!account || account.active === false || !verifyPassword(password, account.passwordHash)) {
    await audit(user || 'anonymous', 'auth.login.failed', 'session', null, { ip: sha256(ip).slice(0, 16) })
    throw Object.assign(new Error('账号或密码不正确'), { status: 401, code: 'INVALID_CREDENTIALS' })
  }

  // TOTP 两步验证：启用后必须同时提供动态码或一次性恢复码；
  // 恢复码校验成功后立即删除，避免同一个码被重复使用。
  if (account.totp?.enabled) {
    const inputCode = typeof totp === 'string' ? totp.trim() : ''
    let passed = inputCode ? verifyTotp(account.totp.secret, inputCode) : false
    let recoveryIndex = -1
    if (!passed && inputCode) {
      recoveryIndex = matchRecoveryCode(account.totp.recoveryCodes, inputCode)
      if (recoveryIndex >= 0) passed = true
    }
    if (!passed) {
      await audit(account.user, 'auth.login.totp.failed', 'session', null, { ip: sha256(ip).slice(0, 16) })
      throw Object.assign(new Error(inputCode ? '两步验证码不正确或已过期' : '请输入两步验证码'), {
        status: 401,
        code: inputCode ? 'INVALID_TOTP' : 'TOTP_REQUIRED',
      })
    }
    if (recoveryIndex >= 0) {
      await users.update((d) => {
        const row = d.users.find((u) => u.id === account.id)
        if (row?.totp?.recoveryCodes) row.totp.recoveryCodes.splice(recoveryIndex, 1)
      })
    }
  }

  const issued = await issueSession(account)
  await audit(account.user, 'auth.login', 'session', null, { ip: sha256(ip).slice(0, 16) })
  return issued
}

/**
 * 为已通过身份校验的账号签发会话（密码登录与 GitHub OAuth 登录共用）。
 * 只写 sessions 存储，不写审计，调用方按各自登录方式记录。
 */
export async function issueSession(account) {
  const { sessions } = await getStores()
  const sid = randomBytes(32).toString('hex')
  const expiresAt = Date.now() + env.sessionTtlMs
  await sessions.update((d) => {
    // BE-03：只存 sid 的哈希；过期会话在登录时清理，并限制总量
    d.sessions = d.sessions.filter((s) => s.expiresAt > Date.now()).slice(-500)
    d.sessions.push({ id: sessionKey(sid), userId: account.id, authVersion: account.authVersion ?? 0, user: account.user, role: account.role, createdAt: Date.now(), expiresAt })
  })
  return {
    sid,
    session: {
      mode: 'real',
      user: account.user,
      role: account.role,
      permissions: permissionsOf(account.role),
      expiresAt: new Date(expiresAt).toISOString(),
    },
  }
}

export function sessionCookie(sid) {
  return cookie(sid, env.sessionTtlMs)
}

export async function getSession(req) {
  const sid = await readSid(req)
  if (sid) {
    const { sessions, users } = await getStores()
    const data = await sessions.read()
    const found = data.sessions.find((s) => s.id === sessionKey(sid))
    if (found && found.expiresAt >= Date.now()) {
      const account = (await users.read()).users.find((u) => found.userId ? u.id === found.userId : u.user === found.user)
      if (!account || account.active === false || (account.authVersion ?? 0) !== (found.authVersion ?? 0)) return null
      return {
        mode: 'real',
        userId: account.id,
        user: account.user,
        role: account.role,
        permissions: permissionsOf(account.role),
        expiresAt: new Date(found.expiresAt).toISOString(),
        sid,
      }
    }
  }
  return tokenSession(req)
}

export async function logout(req) {
  const sid = await readSid(req)
  const session = await getSession(req)
  if (sid) {
    const { sessions } = await getStores()
    await sessions.update((d) => {
      d.sessions = d.sessions.filter((s) => s.id !== sessionKey(sid))
    })
  }
  if (session) await audit(session.user, 'auth.logout', 'session', null, null)
  return clearCookie()
}

export const ROLE_WRITE = ['owner', 'admin', 'editor']
export const ROLE_ADMIN = ['owner', 'admin']

/**
 * owner 是 admin 的超集：任何允许 admin 的角色集都自动放行 owner，
 * 避免逐个路由改写历史 `['admin']` 字面量导致 owner 迁移后反而丢权。
 */
export function requireRole(session, roles = ROLE_WRITE) {
  if (!session) throw Object.assign(new Error('未登录'), { status: 401, code: 'UNAUTHORIZED' })
  const allowed = new Set(roles)
  if (allowed.has('admin')) allowed.add('owner')
  if (!allowed.has(session.role)) throw Object.assign(new Error('当前角色无权执行该操作'), { status: 403, code: 'FORBIDDEN' })
  return session
}

/**
 * owner 角色幂等迁移（需求 5.7.3 / design.md 1.1.3）：当不存在 owner 时，
 * 把首个 admin 账号升级为 owner，迁移只执行一次并写审计。返回迁移的用户名或 null。
 */
export async function migrateOwner() {
  const store = (await getStores()).users
  let migrated = null
  await store.update((data) => {
    if (data.users.some((u) => u.role === 'owner')) return
    const firstAdmin = data.users.find((u) => u.role === 'admin')
    if (firstAdmin) {
      firstAdmin.role = 'owner'
      migrated = firstAdmin.user
    }
  })
  if (migrated) await audit('system', 'auth.owner.migrate', 'user', { role: 'admin' }, { user: migrated, role: 'owner' })
  return migrated
}
