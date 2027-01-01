/**
 * 外部集成与危险账号操作。
 *
 * 集成配置：SMTP / GitHub / 微信公众号 / CDN / GitHub OAuth / AI 场景开关；
 * 业务动作：周报邮件、GitHub README 同步、公众号草稿箱同步；
 * 危险操作：站点所有权转移、当前账号注销（均需密码确认与审计）。
 */
import { createHash, randomInt } from 'node:crypto'
import { route } from '../lib/router.mjs'
import { sendJson, sendError, readJson } from '../lib/http.mjs'
import { getStores } from '../lib/store.mjs'
import { getSession, requireRole, audit, verifyPassword, clearCookie, ROLE_ADMIN } from '../lib/auth.mjs'
import { getIntegrations, saveIntegration, saveUploadRules } from '../lib/integrations.mjs'
import { verifySmtp, sendReportEmail, sendMail, escapeHtml } from '../lib/mail.mjs'
import { verifyGithub, buildReadme, syncReadme } from '../lib/github.mjs'
import { verifyWechat, addDraft } from '../lib/wechat.mjs'
import { verifyCdn } from '../lib/cdn.mjs'
import { buildWeeklyReport } from '../lib/report.mjs'
import { text } from '../lib/validate.mjs'

const KINDS = ['smtp', 'github', 'wechat', 'cdn', 'oauth', 'ai']
const admin = (session) => requireRole(session, ROLE_ADMIN)
const emailOk = (value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

route('GET', '/api/admin/integrations', async ({ req, res }) => {
  admin(await getSession(req))
  sendJson(res, 200, await getIntegrations())
})

/** 开启某个集成时必须填齐关键字段；未开启时允许先保存部分配置。 */
function validateIntegration(kind, body) {
  if (kind === 'smtp' && body.enabled) {
    if (!String(body.host ?? '').trim()) throw Object.assign(new Error('请填写 SMTP 主机'), { status: 422, code: 'SMTP_HOST_REQUIRED' })
    if (!emailOk(body.from)) throw Object.assign(new Error('发件人邮箱格式不正确'), { status: 422, code: 'INVALID_FROM' })
    if (!emailOk(body.to)) throw Object.assign(new Error('默认收件人邮箱格式不正确'), { status: 422, code: 'INVALID_TO' })
  }
  if (kind === 'github' && body.enabled && (!String(body.owner ?? '').trim() || !String(body.repo ?? '').trim())) {
    throw Object.assign(new Error('请填写 GitHub 用户名与仓库名'), { status: 422, code: 'GITHUB_REPO_REQUIRED' })
  }
  if (kind === 'wechat' && body.enabled && !String(body.appId ?? '').trim()) {
    throw Object.assign(new Error('请填写公众号 AppID'), { status: 422, code: 'WECHAT_APPID_REQUIRED' })
  }
  if (kind === 'cdn' && body.enabled) {
    if (body.provider === 'generic' && !/^https?:\/\//i.test(String(body.endpoint ?? ''))) {
      throw Object.assign(new Error('通用 CDN 刷新端点必须是 http(s) URL'), { status: 422, code: 'CDN_ENDPOINT_REQUIRED' })
    }
    if (body.provider !== 'generic' && !String(body.zoneId ?? '').trim()) {
      throw Object.assign(new Error('Cloudflare 需要填写 Zone ID'), { status: 422, code: 'CDN_ZONE_REQUIRED' })
    }
  }
  if (kind === 'oauth' && body.github?.enabled && !String(body.github.clientId ?? '').trim()) {
    throw Object.assign(new Error('请填写 GitHub OAuth Client ID'), { status: 422, code: 'OAUTH_CLIENT_REQUIRED' })
  }
}

route('PUT', '/api/admin/integrations/:kind', async ({ req, res, reqId, params, session }) => {
  const login = admin(await getSession(req))
  if (!KINDS.includes(params.kind)) return sendError(res, 404, 'UNKNOWN_INTEGRATION', '未知的集成类型', reqId)
  const body = await readJson(req, 64 * 1024)
  validateIntegration(params.kind, body)
  const updated = await saveIntegration(params.kind, body)
  await audit(login.user, `integration.${params.kind}.save`, params.kind, null, {
    enabled: Boolean(body.enabled ?? body.github?.enabled),
    fields: Object.keys(body),
  })
  sendJson(res, 200, updated)
})

route('POST', '/api/admin/integrations/:kind/test', async ({ req, res, reqId, params, session }) => {
  const login = admin(await getSession(req))
  if (!KINDS.includes(params.kind)) return sendError(res, 404, 'UNKNOWN_INTEGRATION', '未知的集成类型', reqId)
  let result
  if (params.kind === 'smtp') result = await verifySmtp()
  else if (params.kind === 'github') result = await verifyGithub()
  else if (params.kind === 'wechat') result = await verifyWechat()
  else if (params.kind === 'cdn') result = await verifyCdn()
  else if (params.kind === 'oauth') result = { ok: true, note: '配置完整；请到 GitHub OAuth App 回调地址完成一次真实绑定验证' }
  else result = { ok: true, note: 'AI 场景开关无需外部凭据，保存后立即生效' }
  await audit(login.user, `integration.${params.kind}.test`, params.kind, null, { ok: result.ok })
  sendJson(res, 200, result)
})

/* ------------------------------- 上传限制 ------------------------------- */

route('GET', '/api/admin/upload-rules', async ({ req, res }) => {
  requireRole(await getSession(req))
  const rules = (await getIntegrations()).uploadRules
  sendJson(res, 200, rules)
})

route('PUT', '/api/admin/upload-rules', async ({ req, res, session }) => {
  const login = admin(await getSession(req))
  const body = await readJson(req, 32 * 1024)
  const rules = await saveUploadRules(body)
  await audit(login.user, 'files.upload-rules.update', 'uploadRules', null, rules)
  sendJson(res, 200, rules)
})

/* ------------------------------- 邮箱验证 ------------------------------- */

route('POST', '/api/admin/email/verify/send', async ({ req, res, reqId, session }) => {
  const login = requireRole(await getSession(req))
  const { settings } = await getStores()
  const data = await settings.read()
  const email = String(data.profile?.email ?? '').trim()
  if (!email) return sendError(res, 422, 'EMAIL_MISSING', '请先在「个人中心 → 资料」填写邮箱', reqId)
  const code = String(randomInt(0, 1000000)).padStart(6, '0')
  const record = {
    userId: login.userId ?? null,
    user: login.user,
    email,
    codeHash: createHash('sha256').update(code).digest('hex'),
    expiresAt: Date.now() + 10 * 60 * 1000,
    sentAt: new Date().toISOString(),
  }
  await sendMail({
    to: email,
    subject: 'WYX.SPACE 邮箱验证码',
    text: `你的邮箱验证码是 ${code}，10 分钟内有效。如果不是你本人操作，请忽略本邮件。`,
    html: `<p>你的邮箱验证码是 <strong style="font-size:20px;letter-spacing:4px">${escapeHtml(code)}</strong></p><p>10 分钟内有效。如果不是你本人操作，请忽略本邮件。</p>`,
  })
  await settings.update((d) => {
    d.emailVerification = record
    d.updatedAt = new Date().toISOString()
  })
  await audit(login.user, 'email.verify.send', 'email', null, { email })
  sendJson(res, 200, { ok: true, email, expiresIn: 600 })
})

route('POST', '/api/admin/email/verify/confirm', async ({ req, res, reqId, session }) => {
  const login = requireRole(await getSession(req))
  const body = await readJson(req, 8 * 1024)
  const code = text(body.code, { field: '验证码', min: 4, max: 10 })
  const { settings, users } = await getStores()
  const record = (await settings.read()).emailVerification
  if (!record || record.user !== login.user) return sendError(res, 422, 'EMAIL_CODE_MISSING', '请先发送验证码', reqId)
  if (record.expiresAt < Date.now()) return sendError(res, 422, 'EMAIL_CODE_EXPIRED', '验证码已过期，请重新发送', reqId)
  const digest = createHash('sha256').update(code.trim()).digest('hex')
  if (digest !== record.codeHash) return sendError(res, 422, 'EMAIL_CODE_INVALID', '验证码不正确', reqId)
  await users.update((d) => {
    const row = d.users.find((u) => u.id === login.userId || u.user === login.user)
    if (row) {
      row.emailVerified = { email: record.email, at: new Date().toISOString() }
      row.updatedAt = new Date().toISOString()
    }
  })
  await settings.update((d) => {
    delete d.emailVerification
    d.updatedAt = new Date().toISOString()
  })
  await audit(login.user, 'email.verify.confirm', 'email', null, { email: record.email })
  sendJson(res, 200, { ok: true, email: record.email, verifiedAt: new Date().toISOString() })
})

/* --------------------------- 周报 / GitHub / 微信 --------------------------- */

route('POST', '/api/admin/report/send', async ({ req, res, session }) => {
  const login = admin(await getSession(req))
  const body = await readJson(req, 32 * 1024)
  const report = await buildWeeklyReport()
  const result = await sendReportEmail({ to: body.to, report })
  await audit(login.user, 'report.email.send', 'report', null, { to: result.to, messageId: result.messageId })
  sendJson(res, 200, { ...result, report })
})

route('POST', '/api/admin/sync/github/readme', async ({ req, res, session }) => {
  const login = admin(await getSession(req))
  const { content, settings } = await getStores()
  const [data, settingsData] = await Promise.all([content.read(), settings.read()])
  const articles = (data.articles ?? [])
    .filter((a) => a.status === 'published')
    .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))
  const projects = (data.projects ?? []).filter((p) => p.status === 'published')
  const markdown = buildReadme({
    site: settingsData.site ?? data.siteMeta,
    profile: settingsData.profile ?? data.profile,
    articles,
    projects,
  })
  const result = await syncReadme(markdown)
  await audit(login.user, 'sync.github.readme', 'github', null, { ...result, bytes: Buffer.byteLength(markdown) })
  sendJson(res, 200, { ...result, bytes: Buffer.byteLength(markdown), articles: articles.length, projects: projects.length })
})

route('POST', '/api/admin/sync/wechat/:articleId', async ({ req, res, reqId, params, session }) => {
  const login = admin(await getSession(req))
  const { content, settings } = await getStores()
  const [data, settingsData] = await Promise.all([content.read(), settings.read()])
  const article = (data.articles ?? []).find((a) => a.id === params.articleId)
  if (!article) return sendError(res, 404, 'NOT_FOUND', '文章不存在', reqId)
  const site = settingsData.site ?? data.siteMeta
  const result = await addDraft(article, { siteUrl: site?.url ?? '' })
  await audit(login.user, 'sync.wechat.draft', params.articleId, null, { mediaId: result.mediaId })
  sendJson(res, 200, result)
})

/* --------------------------- 所有权转移 / 注销 --------------------------- */

route('POST', '/api/admin/account/transfer', async ({ req, res, reqId, session }) => {
  const login = requireRole(await getSession(req), ['owner'])
  const body = await readJson(req, 32 * 1024)
  const targetId = text(body.targetUserId, { field: '目标账号', min: 1, max: 80 })
  const password = text(body.password, { field: '当前密码', min: 1, max: 128 })
  const { users, sessions } = await getStores()
  const data = await users.read()
  const me = data.users.find((u) => u.id === login.userId || u.user === login.user)
  if (!me || !verifyPassword(password, me.passwordHash)) {
    return sendError(res, 401, 'INVALID_CREDENTIALS', '当前密码不正确', reqId)
  }
  const target = data.users.find((u) => u.id === targetId)
  if (!target) return sendError(res, 404, 'NOT_FOUND', '目标账号不存在', reqId)
  if (target.id === me.id) return sendError(res, 422, 'TRANSFER_TO_SELF', '不能转移给自己', reqId)
  if (target.active === false) return sendError(res, 422, 'TARGET_INACTIVE', '目标账号已停用，请先启用', reqId)
  if (!['admin', 'editor'].includes(target.role)) {
    return sendError(res, 422, 'INVALID_TARGET_ROLE', '目标账号角色必须是 admin 或 editor', reqId)
  }
  await users.update((d) => {
    const current = d.users.find((u) => u.id === me.id)
    const next = d.users.find((u) => u.id === target.id)
    current.role = 'admin'
    current.authVersion = (current.authVersion ?? 0) + 1
    next.role = 'owner'
    next.authVersion = (next.authVersion ?? 0) + 1
    current.updatedAt = new Date().toISOString()
    next.updatedAt = new Date().toISOString()
  })
  // 双方全部会话失效：角色变更必须重新登录，避免旧 Cookie 继续使用旧权限语义
  await sessions.update((d) => {
    d.sessions = d.sessions.filter((s) => s.userId !== me.id && s.userId !== target.id)
  })
  await audit(login.user, 'account.owner.transfer', target.id, { owner: me.user }, { owner: target.user })
  sendJson(res, 200, { ok: true, owner: target.user, note: '所有权已转移，双方需要重新登录' }, { 'Set-Cookie': clearCookie() })
})

route('DELETE', '/api/admin/account', async ({ req, res, reqId, session }) => {
  const login = requireRole(await getSession(req), ['owner', 'admin', 'editor'])
  const body = await readJson(req, 32 * 1024)
  const password = text(body.password, { field: '当前密码', min: 1, max: 128 })
  const { users, sessions } = await getStores()
  const data = await users.read()
  const me = data.users.find((u) => u.id === login.userId || u.user === login.user)
  if (!me || !verifyPassword(password, me.passwordHash)) {
    return sendError(res, 401, 'INVALID_CREDENTIALS', '当前密码不正确', reqId)
  }
  const activeOwners = data.users.filter((u) => u.role === 'owner' && u.active !== false)
  if (me.role === 'owner' && activeOwners.length <= 1) {
    return sendError(res, 422, 'LAST_OWNER', '这是最后一个 owner 账号，请先转移所有权后再注销', reqId)
  }
  await users.update((d) => {
    d.users = d.users.filter((u) => u.id !== me.id)
  })
  await sessions.update((d) => {
    d.sessions = d.sessions.filter((s) => s.userId !== me.id)
  })
  await audit(login.user, 'account.delete', me.id, { user: me.user, role: me.role }, null)
  sendJson(res, 200, { ok: true, note: '账号已注销' }, { 'Set-Cookie': clearCookie() })
})