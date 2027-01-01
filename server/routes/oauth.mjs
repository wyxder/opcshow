/**
 * GitHub OAuth：后台账号绑定 + 使用 GitHub 登录后台。
 *
 * 配置位于「系统设置 → 集成 → GitHub OAuth」。state 只存内存（单实例部署），
 * 一次性消费且 10 分钟过期；回调地址优先使用后台配置，否则按站点地址拼接。
 */
import { randomBytes } from 'node:crypto'
import { route } from '../lib/router.mjs'
import { sendJson, sendError } from '../lib/http.mjs'
import { getStores } from '../lib/store.mjs'
import { getSession, requireRole, audit, issueSession, sessionCookie } from '../lib/auth.mjs'
import { getIntegrations, integrationSecret } from '../lib/integrations.mjs'
import { env } from '../lib/env.mjs'

const states = new Map()
const oauthBase = () => (process.env.OAUTH_GITHUB_BASE || 'https://github.com').replace(/\/$/, '')
const apiBase = () => (process.env.GITHUB_API_BASE || 'https://api.github.com').replace(/\/$/, '')

function pruneStates() {
  const now = Date.now()
  for (const [key, value] of states) if (value.expiresAt < now) states.delete(key)
}

function callbackUrl(req, cfg, site) {
  if (cfg.callbackUrl) return cfg.callbackUrl
  if (site?.url) return `${String(site.url).replace(/\/$/, '')}/api/oauth/github/callback`
  const proto = String(req.headers['x-forwarded-proto'] ?? (env.cookieSecure ? 'https' : 'http')).split(',')[0]
  return `${proto}://${req.headers.host ?? '127.0.0.1:8787'}/api/oauth/github/callback`
}

async function oauthConfig() {
  const { oauth } = await getIntegrations()
  const cfg = oauth.github
  if (!cfg.clientId) throw Object.assign(new Error('GitHub OAuth 未配置'), { status: 503, code: 'OAUTH_NOT_CONFIGURED' })
  const clientSecret = await integrationSecret('oauthGithub', 'clientSecret')
  if (!clientSecret) throw Object.assign(new Error('GitHub OAuth Client Secret 无法解密：请检查 MODEL_SECRET'), { status: 503, code: 'OAUTH_NOT_CONFIGURED' })
  return { ...cfg, clientSecret }
}

route('GET', '/api/oauth/status', async ({ res }) => {
  const { oauth } = await getIntegrations()
  sendJson(res, 200, { github: { enabled: Boolean(oauth.github.ready) } })
})

route('GET', '/api/admin/oauth/github/start', async ({ req, res, url, reqId }) => {
  const mode = url.searchParams.get('mode') === 'login' ? 'login' : 'bind'
  const login = await getSession(req)
  if (mode === 'bind' && !login) return sendError(res, 401, 'UNAUTHORIZED', '请先登录后再绑定 GitHub', reqId)
  const cfg = await oauthConfig()
  if (!cfg.enabled) return sendError(res, 503, 'OAUTH_DISABLED', 'GitHub OAuth 未启用', reqId)
  const { settings } = await getStores()
  const site = (await settings.read()).site
  const redirectUri = callbackUrl(req, cfg, site)
  pruneStates()
  const state = randomBytes(24).toString('base64url')
  states.set(state, { mode, userId: login?.userId ?? null, redirectUri, expiresAt: Date.now() + 10 * 60 * 1000 })
  const auth = new URL(`${oauthBase()}/login/oauth/authorize`)
  auth.searchParams.set('client_id', cfg.clientId)
  auth.searchParams.set('redirect_uri', redirectUri)
  auth.searchParams.set('scope', 'read:user')
  auth.searchParams.set('state', state)
  sendJson(res, 200, { url: auth.toString(), redirectUri, mode })
})

route('GET', '/api/oauth/github/callback', async ({ req, res, url }) => {
  const fail = (reason) => {
    res.writeHead(302, { Location: `/admin/?oauth=error&reason=${encodeURIComponent(reason)}`, 'Cache-Control': 'no-store' })
    res.end()
  }
  const state = String(url.searchParams.get('state') ?? '')
  const code = String(url.searchParams.get('code') ?? '')
  const record = states.get(state)
  if (!record || record.expiresAt < Date.now() || !code) {
    states.delete(state)
    return fail('invalid_state')
  }
  states.delete(state)
  try {
    const cfg = await oauthConfig()
    const tokenRes = await fetch(`${oauthBase()}/login/oauth/access_token`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        code,
        redirect_uri: record.redirectUri,
      }),
      signal: AbortSignal.timeout(20000),
    })
    const tokenData = await tokenRes.json().catch(() => null)
    const accessToken = tokenData?.access_token
    if (!tokenRes.ok || !accessToken) return fail(tokenData?.error ?? 'token_exchange_failed')
    const userRes = await fetch(`${apiBase()}/user`, {
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${accessToken}`, 'User-Agent': 'wyx-space-admin' },
      signal: AbortSignal.timeout(20000),
    })
    const gh = await userRes.json().catch(() => null)
    if (!userRes.ok || !gh?.id) return fail('github_user_failed')
    const { users } = await getStores()

    if (record.mode === 'login') {
      const found = (await users.read()).users.find((u) => String(u.oauth?.github?.id ?? '') === String(gh.id))
      if (!found || found.active === false) return fail('unbound')
      const issued = await issueSession(found)
      await audit(found.user, 'auth.login.oauth', 'session', null, { provider: 'github', login: gh.login })
      res.writeHead(302, {
        Location: '/admin/overview/overview?oauth=login',
        'Set-Cookie': sessionCookie(issued.sid),
        'Cache-Control': 'no-store',
      })
      return res.end()
    }

    if (!record.userId) return fail('session_expired')
    const account = (await users.read()).users.find((u) => u.id === record.userId)
    if (!account || account.active === false) return fail('account_missing')
    await users.update((d) => {
      const row = d.users.find((u) => u.id === record.userId)
      row.oauth = row.oauth ?? {}
      row.oauth.github = {
        id: String(gh.id),
        login: gh.login ?? '',
        avatar: gh.avatar_url ?? null,
        boundAt: new Date().toISOString(),
      }
      row.updatedAt = new Date().toISOString()
    })
    await audit(account.user, 'oauth.github.bind', account.id, null, { login: gh.login })
    res.writeHead(302, { Location: '/admin/profile/account?oauth=bound', 'Cache-Control': 'no-store' })
    return res.end()
  } catch (err) {
    return fail(err?.message ?? 'oauth_failed')
  }
})

route('GET', '/api/admin/oauth/github/status', async ({ req, res }) => {
  const login = requireRole(await getSession(req), ['owner', 'admin', 'editor'])
  const { users } = await getStores()
  const account = (await users.read()).users.find((u) => u.id === login.userId || u.user === login.user)
  const { oauth } = await getIntegrations()
  sendJson(res, 200, {
    configured: Boolean(oauth.github.ready),
    enabled: Boolean(oauth.github.enabled),
    bound: Boolean(account?.oauth?.github?.id),
    login: account?.oauth?.github?.login ?? null,
    avatar: account?.oauth?.github?.avatar ?? null,
    boundAt: account?.oauth?.github?.boundAt ?? null,
  })
})

route('POST', '/api/admin/oauth/github/unbind', async ({ req, res, reqId }) => {
  const login = requireRole(await getSession(req), ['owner', 'admin', 'editor'])
  const { users } = await getStores()
  const account = (await users.read()).users.find((u) => u.id === login.userId || u.user === login.user)
  if (!account?.oauth?.github?.id) return sendError(res, 404, 'NOT_BOUND', '当前账号尚未绑定 GitHub', reqId)
  await users.update((d) => {
    const row = d.users.find((u) => u.id === account.id)
    if (row?.oauth) delete row.oauth.github
    row.updatedAt = new Date().toISOString()
  })
  await audit(login.user, 'oauth.github.unbind', account.id, null, null)
  sendJson(res, 200, { ok: true })
})