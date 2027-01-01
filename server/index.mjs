/**
 * WYX.SPACE API 入口（零依赖 Node，fx.md 第 4 节的最小可运行实现）。
 *
 * 启动：npm run api
 * 默认 127.0.0.1:8787；开发时把前端 VITE_API_BASE 指向 http://127.0.0.1:8787
 * 生产建议反向代理到 /api，并开启 HTTPS（Cookie 自动 Secure）。
 */
import { createServer } from 'node:http'
import { env, assertSecureConfig, warnOptionalConfig } from './lib/env.mjs'
import { applyCors, setCommonHeaders, sendError, checkOrigin, errorOf, logEvent, requestId, serializeIdempotent } from './lib/http.mjs'
import { match } from './lib/router.mjs'
import { ensureUsers, getSession, audit, migrateOwner } from './lib/auth.mjs'
import { recoverJobs } from './lib/jobs.mjs'
import { acquireInstanceLock } from './lib/instance-lock.mjs'
import { startScheduler } from './lib/scheduler.mjs'
import { cleanupTmpFiles, migrateContentDomains } from './lib/store.mjs'
import { evaluateIpGuard } from './lib/ipguard.mjs'
import { getIndex } from './ai/indexer.mjs'

import './routes/auth.mjs'
import './routes/content.mjs'
import './routes/guestbook.mjs'
import './routes/files.mjs'
import './routes/analytics.mjs'
import './routes/ai.mjs'
import './routes/shares.mjs'
import './routes/avatar.mjs'
import './routes/system.mjs'
import './routes/settings.mjs'
import './routes/admin.mjs'
import './routes/adminx.mjs'
import './routes/security.mjs'
import './routes/seo.mjs'
import './routes/diagnostics.mjs'
import './routes/integrations.mjs'
import './routes/oauth.mjs'

const bootAt = Date.now()

const server = createServer(async (req, res) => {
  const reqId = requestId()
  const started = Date.now()
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  setCommonHeaders(res, req)
  applyCors(req, res)
  res.setHeader('X-Request-Id', reqId)

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    return res.end()
  }

  if (!checkOrigin(req)) {
    logEvent('warn', 'security.origin.rejected', { reqId, origin: req.headers.origin, path: url.pathname })
    return sendError(res, 403, 'ORIGIN_FORBIDDEN', '来源不被允许', reqId)
  }

  // IP 白名单真实执行：健康探针始终放行，回环地址由 ipguard 内部放行。
  if (!['/healthz', '/readyz'].includes(url.pathname)) {
    try {
      const guard = await evaluateIpGuard(req)
      if (guard.enabled && !guard.allowed) {
        logEvent('warn', 'security.ip.rejected', { reqId, ip: guard.ip, path: url.pathname })
        return sendError(res, 403, 'IP_NOT_ALLOWED', '当前来源不在 IP 白名单内', reqId)
      }
    } catch (err) {
      logEvent('error', 'security.ip_guard.error', { reqId, error: err?.message })
      return sendError(res, 503, 'IP_GUARD_UNAVAILABLE', 'IP 白名单读取失败，已拒绝请求', reqId)
    }
  }

  let hit
  try {
    hit = match(req.method ?? 'GET', url.pathname)
  } catch {
    return sendError(res, 400, 'BAD_REQUEST', '请求路径编码不合法', reqId)
  }
  if (!hit) {
    return sendError(res, 404, 'NOT_FOUND', `没有这个接口：${req.method} ${url.pathname}`, reqId)
  }

  try {
    const session = await getSession(req).catch(() => null)
    await serializeIdempotent(req, () => hit.handler({ req, res, url, reqId, params: hit.params, session }))
    logEvent('info', 'http.request', { reqId, method: req.method, path: url.pathname, status: res.statusCode, ms: Date.now() - started })
  } catch (err) {
    const mapped = errorOf(err)
    logEvent('error', 'http.error', { reqId, method: req.method, path: url.pathname, ...mapped, stack: err?.stack?.split('\n').slice(0, 4).join(' | ') })
    if (!res.headersSent) sendError(res, mapped.status, mapped.code, mapped.message, reqId, { details: err?.details })
    else res.end()
  }
})

async function boot() {
  // BE-01：缺口令 / 仍用示例口令时直接拒绝启动
  assertSecureConfig()
  warnOptionalConfig()
  // 需求 4.2.4：单实例串行写，多实例启动直接拒绝
  await acquireInstanceLock()
  const cleaned = await cleanupTmpFiles()
  if (cleaned) logEvent('info', 'store.tmp.cleaned', { count: cleaned })
  await ensureUsers()
  // 新增内容域（恋爱记录 / 自媒体矩阵等）与封面字段：给老库补种，只补缺失项
  if (await migrateContentDomains()) logEvent('info', 'store.content.migrated', { reason: 'new-domains-or-fields' })
  const migrated = await migrateOwner()
  if (migrated) logEvent('info', 'auth.owner.migrated', { user: migrated })
  const recovered = await recoverJobs()
  if (recovered) logEvent('info', 'jobs.recovered', { count: recovered })
  await getIndex()
  server.listen(env.port, env.host, () => {
    logEvent('info', 'server.start', {
      url: `http://${env.host}:${env.port}`,
      dataDir: env.dataDir,
      cors: env.corsOrigins,
      model: env.ai.apiKey ? 'configured' : 'retrieval-only',
      bootMs: Date.now() - bootAt,
    })
    startScheduler()
  })
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    logEvent('info', 'server.stop', { signal })
    audit('system', 'server.stop', 'process', null, { signal }).finally(() => server.close(() => process.exit(0)))
  })
}

boot().catch((err) => {
  console.error('boot failed', err)
  process.exit(1)
})
