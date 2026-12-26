/**
 * 个人中心 → 安全：TOTP 两步验证。
 *
 * GET  /api/admin/2fa                  读取当前账号两步验证状态
 * POST /api/admin/2fa/setup            生成待确认密钥与 otpauth URI
 * POST /api/admin/2fa/enable           校验动态码后启用，并一次性返回恢复码
 * POST /api/admin/2fa/disable          校验当前密码后关闭
 * POST /api/admin/2fa/recovery/reset   校验动态码后重新生成恢复码
 */
import { route } from '../lib/router.mjs'
import { readJson, sendError, sendJson } from '../lib/http.mjs'
import { getStores } from '../lib/store.mjs'
import { audit, getSession, requireRole, verifyPassword } from '../lib/auth.mjs'
import { object, text } from '../lib/validate.mjs'
import {
  generateRecoveryCodes,
  generateTotpSecret,
  matchRecoveryCode,
  totpUri,
  verifyTotp,
} from '../lib/totp.mjs'

const readAccount = async (session) => {
  const data = await (await getStores()).users.read()
  const account = (data.users ?? []).find((u) => u.id === session.userId || u.user === session.user)
  if (!account) throw Object.assign(new Error('当前账号不存在'), { status: 404, code: 'NOT_FOUND' })
  return account
}

const twoFactorView = (account) => ({
  enabled: Boolean(account.totp?.enabled),
  pending: Boolean(account.totpPending?.secret),
  recoveryCodesLeft: Array.isArray(account.totp?.recoveryCodes) ? account.totp.recoveryCodes.length : 0,
  available: true,
})

route('GET', '/api/admin/2fa', async ({ req, res }) => {
  const session = requireRole(await getSession(req))
  sendJson(res, 200, twoFactorView(await readAccount(session)))
})

route('POST', '/api/admin/2fa/setup', async ({ req, res, reqId }) => {
  const session = requireRole(await getSession(req))
  const account = await readAccount(session)
  if (account.totp?.enabled) return sendError(res, 409, 'TOTP_ALREADY_ENABLED', '两步验证已启用，如需更换请先关闭', reqId)
  const secret = generateTotpSecret()
  const users = (await getStores()).users
  await users.update((data) => {
    const target = (data.users ?? []).find((u) => u.id === account.id)
    if (target) target.totpPending = { secret, createdAt: new Date().toISOString() }
  })
  await audit(session.user, 'auth.2fa.setup', 'user', null, null)
  sendJson(res, 200, {
    secret,
    account: account.user,
    issuer: 'WYX.SPACE',
    otpauthUri: totpUri({ secret, account: account.user }),
  })
})

route('POST', '/api/admin/2fa/enable', async ({ req, res, reqId }) => {
  const session = requireRole(await getSession(req))
  const body = object(await readJson(req, 16 * 1024))
  const code = text(body.code, { field: '验证码', min: 6, max: 8 })
  const account = await readAccount(session)
  const secret = account.totpPending?.secret
  if (!secret) return sendError(res, 409, 'TOTP_SETUP_REQUIRED', '请先生成两步验证密钥', reqId)
  if (!verifyTotp(secret, code)) return sendError(res, 422, 'INVALID_TOTP', '动态验证码不正确或已过期，请重试', reqId)
  const recovery = generateRecoveryCodes()
  const users = (await getStores()).users
  await users.update((data) => {
    const target = (data.users ?? []).find((u) => u.id === account.id)
    if (!target) return
    target.totp = {
      enabled: true,
      secret,
      recoveryCodes: recovery.hashes,
      enabledAt: new Date().toISOString(),
    }
    delete target.totpPending
    target.updatedAt = new Date().toISOString()
  })
  await audit(session.user, 'auth.2fa.enable', 'user', null, null)
  sendJson(res, 200, { ok: true, recoveryCodes: recovery.codes })
})

route('POST', '/api/admin/2fa/disable', async ({ req, res, reqId }) => {
  const session = requireRole(await getSession(req))
  const body = object(await readJson(req, 16 * 1024))
  const password = text(body.password, { field: '当前密码', min: 1, max: 128 })
  const account = await readAccount(session)
  if (!account.totp?.enabled) return sendError(res, 409, 'TOTP_NOT_ENABLED', '两步验证尚未启用', reqId)
  if (!verifyPassword(password, account.passwordHash)) return sendError(res, 401, 'INVALID_CREDENTIALS', '当前密码不正确', reqId)
  const users = (await getStores()).users
  await users.update((data) => {
    const target = (data.users ?? []).find((u) => u.id === account.id)
    if (!target) return
    delete target.totp
    delete target.totpPending
    target.updatedAt = new Date().toISOString()
  })
  await audit(session.user, 'auth.2fa.disable', 'user', null, null)
  sendJson(res, 200, { ok: true })
})

route('POST', '/api/admin/2fa/recovery/reset', async ({ req, res, reqId }) => {
  const session = requireRole(await getSession(req))
  const body = object(await readJson(req, 16 * 1024))
  const code = text(body.code, { field: '动态验证码', min: 6, max: 20 })
  const account = await readAccount(session)
  if (!account.totp?.enabled) return sendError(res, 409, 'TOTP_NOT_ENABLED', '两步验证尚未启用', reqId)
  if (!verifyTotp(account.totp.secret, code)) {
    // 允许用当前仍有效的恢复码换新恢复码：用于验证器丢失但还有恢复码的场景
    const hit = matchRecoveryCode(account.totp.recoveryCodes, code)
    if (hit < 0) return sendError(res, 422, 'INVALID_TOTP', '动态验证码或恢复码不正确', reqId)
  }
  const recovery = generateRecoveryCodes()
  const users = (await getStores()).users
  await users.update((data) => {
    const target = (data.users ?? []).find((u) => u.id === account.id)
    if (target?.totp) target.totp.recoveryCodes = recovery.hashes
  })
  await audit(session.user, 'auth.2fa.recovery.reset', 'user', null, null)
  sendJson(res, 200, { ok: true, recoveryCodes: recovery.codes })
})