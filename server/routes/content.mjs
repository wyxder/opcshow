/**
 * 内容持久化与发布（fx.md B-01 / B-03）。
 *
 * GET  /api/content/:domain            公开读（只返回 published，ETag + cursor）
 * GET  /api/content/meta               后台概览
 * GET  /api/content/:domain/:id        单条（草稿需要登录）
 * PUT  /api/content/:domain/:id        乐观锁 If-Match version
 * POST /api/content/:domain/:id/status 状态机 draft → pending → published → hidden
 */
import { createHash } from 'node:crypto'
import { route } from '../lib/router.mjs'
import { sendJson, sendError, readJson, paginate, idempotency, rememberIdempotency } from '../lib/http.mjs'
import { getStores } from '../lib/store.mjs'
import { getSession, requireRole } from '../lib/auth.mjs'
import { audit } from '../lib/auth.mjs'
import { text, object, oneOf, safeData } from '../lib/validate.mjs'
import { invalidate } from '../ai/indexer.mjs'
import { guardContent, guardVersion, collectIssues } from '../lib/content-guard.mjs'
import { safeLinks } from '../lib/content-schema.mjs'

const DOMAINS = ['articles', 'projects', 'moments', 'trips', 'tracks', 'friends', 'awards', 'skills', 'resources', 'danmaku', 'love', 'media']
/** 带「页面级设置」的域：记录之外还有一份 meta（如恋爱记录页的倒计时起点、自媒体页的内容系列） */
const META_DOMAINS = ['love', 'media']
const STATUSES = ['draft', 'pending', 'published', 'hidden']
const TRANSITIONS = {
  draft: ['pending', 'published', 'hidden'],
  pending: ['published', 'draft', 'hidden'],
  published: ['hidden', 'draft'],
  hidden: ['draft', 'published'],
}

const assertDomain = (domain) => {
  if (!DOMAINS.includes(domain)) throw Object.assign(new Error(`未知内容域 ${domain}`), { status: 404, code: 'UNKNOWN_DOMAIN' })
}
const metaKey = (domain) => `${domain}Meta`

const etagOf = (payload) => `"${createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 16)}"`

route('GET', '/api/content/meta', async ({ req, res, reqId }) => {
  const { content } = await getStores()
  const data = await content.read()
  const session = await getSession(req)
  // X-06：公开调用只应看到 published 的计数，避免泄露草稿规模
  const visible = (name) => (data[name] ?? []).filter((x) => session || x.status === 'published')
  const counts = Object.fromEntries(DOMAINS.map((d) => [d, visible(d).length]))
  const drafts = session
    ? Object.fromEntries(DOMAINS.map((d) => [d, (data[d] ?? []).filter((x) => x.status !== 'published').length]))
    : null
  sendJson(res, 200, { counts, drafts, toolboxGroups: data.toolboxGroups ?? [], education: data.education ?? [], research: data.research ?? [], stats: data.stats ?? null, version: content.version })
})

/**
 * 页面级设置（必须注册在 /:domain/:id 之前，否则会被当成 id="meta" 的单条读取）。
 *   GET  /api/content/:domain/meta   公开读取（未设置时返回 {}，前台沿用本地快照）
 *   PUT  /api/content/:domain/meta   整体覆盖保存（需登录）
 */
route('GET', '/api/content/:domain/meta', async ({ res, params }) => {
  if (!META_DOMAINS.includes(params.domain)) return assertDomain(params.domain)
  const { content } = await getStores()
  const data = await content.read()
  sendJson(res, 200, data[metaKey(params.domain)] ?? {})
})

route('PUT', '/api/content/:domain/meta', async ({ req, res, reqId, params }) => {
  if (!META_DOMAINS.includes(params.domain)) return assertDomain(params.domain)
  const session = requireRole(await getSession(req))
  const body = object(await readJson(req, 256 * 1024))
  safeLinks(body)
  const { content } = await getStores()
  const before = await content.update((data) => {
    const prev = data[metaKey(params.domain)] ?? null
    data[metaKey(params.domain)] = { ...body, updatedAt: new Date().toISOString() }
    return prev
  })
  await audit(session.user, 'content.meta', params.domain, before, body)
  invalidate()
  sendJson(res, 200, { ok: true })
})

route('GET', '/api/content/:domain/:id', async ({ req, res, reqId, params }) => {  assertDomain(params.domain)
  const { content } = await getStores()
  const data = await content.read()
  const item = (data[params.domain] ?? []).find((x) => x.id === params.id)
  if (!item) return sendError(res, 404, 'NOT_FOUND', '内容不存在', reqId)
  if (item.status !== 'published') {
    const session = await getSession(req)
    if (!session) return sendError(res, 404, 'NOT_FOUND', '内容不存在', reqId)
  }
  sendJson(res, 200, item)
})

route('GET', '/api/content/:domain', async ({ req, res, reqId, params, url }) => {
  assertDomain(params.domain)
  const { content } = await getStores()
  const data = await content.read()
  const session = await getSession(req)
  const scope = url.searchParams.get('scope')
  const all = data[params.domain] ?? []
  const visible = session && scope === 'admin' ? all : all.filter((x) => x.status === 'published')
  const page = paginate(visible, url.searchParams.get('cursor'), url.searchParams.get('limit'))
  const etag = etagOf(page)
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': 'private, max-age=30' })
    return res.end()
  }
  sendJson(res, 200, scope === 'admin' || url.searchParams.get('page') === '1' || url.pathname.startsWith('/api/v1/') ? page : page.items, {
    ETag: etag,
    'Cache-Control': 'private, max-age=30',
    'X-Content-Version': String(content.version),
  })
})

route('PUT', '/api/content/:domain', async ({ req, res, reqId }) => sendError(res, 405, 'METHOD_NOT_ALLOWED', '缺少内容 id', reqId))

route('PUT', '/api/content/:domain/:id', async ({ req, res, reqId, params }) => {
  assertDomain(params.domain)
  const session = requireRole(await getSession(req))
  const body = object(await readJson(req, 2 * 1024 * 1024))
  const cached = idempotency(req, body)
  if (cached) return sendJson(res, 200, cached)

  const { content } = await getStores()
  const result = await content.update((data) => {
    const list = data[params.domain] ?? (data[params.domain] = [])
    const index = list.findIndex((x) => x.id === params.id)
    const before = index === -1 ? null : list[index]
    const currentVersion = before?.version ?? 0
    // 需求 5.2.3：更新已存在内容必须携带并匹配版本号（缺失 428 / 冲突 409）
    if (before) guardVersion(req, before)
    const payload = safeData(object(body.payload ?? body, 'payload'))
    // BE-04：状态只能走 /status 状态机；直接 PUT 里的 status 一律忽略
    const { status: _ignoredStatus, ...editable } = payload
    const next = {
      ...(before ?? { id: params.id, status: 'draft' }),
      ...editable,
      id: params.id,
      version: currentVersion + 1,
      updatedAt: new Date().toISOString(),
    }
    if (!STATUSES.includes(next.status)) next.status = before?.status ?? 'draft'
    // 发布态（含更新已发布内容）必须通过结构与链接校验
    guardContent(params.domain, next, next.status === 'published')
    if (index === -1) list.unshift(next)
    else list[index] = next
    return { before, after: next }
  })
  await audit(session.user, 'content.upsert', `${params.domain}/${params.id}`, result.before, result.after)
  // X-06 / AI-03：内容变了，问答索引必须失效，下次请求重建
  invalidate()
  const out = { id: params.id, version: result.after.version, status: result.after.status }
  rememberIdempotency(req, body, out)
  sendJson(res, 200, out)
})

route('POST', '/api/content/:domain/:id/status', async ({ req, res, reqId, params }) => {
  assertDomain(params.domain)
  const session = requireRole(await getSession(req))
  const body = await readJson(req, 64 * 1024)
  const next = oneOf(body.status, STATUSES, 'status')
  const { content } = await getStores()
  const result = await content.update((data) => {
    const list = data[params.domain] ?? []
    const item = list.find((x) => x.id === params.id)
    if (!item) throw Object.assign(new Error('内容不存在'), { status: 404, code: 'NOT_FOUND' })
    const from = item.status ?? 'draft'
    if (from !== next && !TRANSITIONS[from]?.includes(next)) {
      throw Object.assign(new Error(`非法状态迁移 ${from} → ${next}`), { status: 422, code: 'INVALID_TRANSITION' })
    }
    // 发布分支：状态机合法后再做结构与链接校验
    if (next === 'published') guardContent(params.domain, item, true)
    item.status = next
    item.version = (item.version ?? 0) + 1
    item.updatedAt = new Date().toISOString()
    if (next === 'published') item.publishedAt = item.publishedAt ?? new Date().toISOString()
    return item
  })
  await audit(session.user, 'content.status', `${params.domain}/${params.id}`, null, { status: next })
  invalidate()
  sendJson(res, 200, { id: result.id, status: result.status, version: result.version })
})

route('POST', '/api/content/batch-status', async ({ req, res, reqId }) => {
  const session = requireRole(await getSession(req))
  const body = object(await readJson(req, 512 * 1024))
  const domain = oneOf(body.domain, DOMAINS, 'domain')
  const status = oneOf(body.status, STATUSES, 'status')
  const ids = Array.isArray(body.ids) ? body.ids.filter((x) => typeof x === 'string').slice(0, 50) : []
  if (!ids.length) return sendError(res, 422, 'EMPTY_IDS', '请选择要操作的内容', reqId)
  const { content } = await getStores()
  let changed = 0
  const failed = []
  await content.update((data) => {
    const list = data[domain] ?? []
    for (const id of ids) {
      const item = list.find((x) => x.id === id)
      if (!item) {
        failed.push({ id, reason: '内容不存在' })
        continue
      }
      const from = item.status ?? 'draft'
      if (from !== status && !TRANSITIONS[from]?.includes(status)) {
        failed.push({ id, reason: `非法状态迁移 ${from} → ${status}` })
        continue
      }
      if (status === 'published') {
        try {
          guardContent(domain, item, true)
        } catch (err) {
          failed.push({ id, reason: err?.message ?? '校验失败' })
          continue
        }
      }
      item.status = status
      item.version = (item.version ?? 0) + 1
      item.updatedAt = new Date().toISOString()
      if (status === 'published') item.publishedAt = item.publishedAt ?? new Date().toISOString()
      changed += 1
    }
  })
  await audit(session.user, 'content.batch-status', domain, null, { status, changed, failed: failed.length })
  invalidate()
  sendJson(res, 200, { changed, failed })
})

route('POST', '/api/content/:domain/:id/validate', async ({ req, res, reqId, params }) => {
  assertDomain(params.domain)
  requireRole(await getSession(req))
  const body = object(await readJson(req, 2 * 1024 * 1024))
  const { content } = await getStores()
  const data = await content.read()
  const existing = (data[params.domain] ?? []).find((x) => x.id === params.id) ?? { id: params.id, status: 'draft' }
  const payload = safeData(object(body.payload ?? body, 'payload'))
  const merged = { ...existing, ...payload, id: params.id }
  const issues = collectIssues(params.domain, merged, true)
  sendJson(res, 200, { ok: issues.length === 0, issues })
})

route('DELETE', '/api/content/:domain/:id', async ({ req, res, reqId, params }) => {
  assertDomain(params.domain)
  const session = requireRole(await getSession(req))
  const { content } = await getStores()
  await content.update((data) => {
    const list = data[params.domain] ?? []
    const item = list.find((x) => x.id === params.id)
    if (!item) throw Object.assign(new Error('内容不存在'), { status: 404, code: 'NOT_FOUND' })
    item.status = 'hidden'
    item.version = (item.version ?? 0) + 1
  })
  await audit(session.user, 'content.delete', `${params.domain}/${params.id}`, null, null)
  invalidate()
  sendJson(res, 200, { ok: true })
})

route('POST', '/api/content', async ({ req, res, reqId }) => {
  const session = requireRole(await getSession(req))
  const body = object(await readJson(req, 2 * 1024 * 1024))
  const domain = oneOf(body.domain, DOMAINS, 'domain')
  const id = text(body.id, { field: 'id', min: 1, max: 80 })
  const payload = safeData(object(body.payload ?? {}, 'payload'))
  // BE-04：新建时校验状态枚举，避免写入 archived 这类永远不可见的非法值
  const status = payload.status ? oneOf(payload.status, STATUSES, 'status') : 'draft'
  const { content } = await getStores()
  const created = await content.update((data) => {
    const list = data[domain] ?? (data[domain] = [])
    if (list.some((x) => x.id === id)) throw Object.assign(new Error('id 已存在'), { status: 409, code: 'DUPLICATE_ID' })
    const item = { ...payload, id, status, version: 1, createdAt: new Date().toISOString() }
    // 新建即发布（如动态直发）同样必须通过结构与链接校验
    if (status === 'published') guardContent(domain, item, true)
    list.unshift(item)
    return item
  })
  await audit(session.user, 'content.create', `${domain}/${id}`, null, created)
  invalidate()
  sendJson(res, 201, { id, version: created.version, status: created.status })
})
