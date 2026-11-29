/**
 * 异步任务、备份、可观测性与 OpenAPI（fx.md B-07 / B-09 / B-10 / B-11 / F-14）。
 *
 * POST /api/resume/parse            简历解析任务（文本 / DOCX base64 → 结构化字段）
 * GET  /api/jobs/:id                任务状态（重试 / 死信可见）
 * POST /api/admin/backup            全量 JSON 快照
 * GET  /api/admin/backup            快照列表
 * POST /api/admin/backup/:id/restore 恢复
 * GET  /api/admin/metrics           运行指标
 * GET  /api/og/:id.svg              每篇文章专属 OG 图（构建期脚本也会用同一逻辑）
 * GET  /api/openapi.json            OpenAPI 3.1
 */
import { mkdir, readdir, readFile, writeFile, rm, stat } from 'node:fs/promises'
import { randomBytes, createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { route, routes } from '../lib/router.mjs'
import { sendJson, sendError, readJson } from '../lib/http.mjs'
import { env } from '../lib/env.mjs'
import { getStores, backupSnapshot, restoreSnapshot } from '../lib/store.mjs'
import { getSession, requireRole, audit, ROLE_ADMIN } from '../lib/auth.mjs'
import { text, object } from '../lib/validate.mjs'
import { invalidate } from '../ai/indexer.mjs'
import { createVersion } from '../lib/resume.mjs'
import { encodeBackup, decodeBackup, restoreBackup } from '../lib/backup.mjs'

const BACKUP_DIR = resolve(env.dataDir, 'backups')
const startedAt = Date.now()

/* ---------------------------------- jobs ---------------------------------- */

const activeJobs = new Set()
async function runJob(id) {
  if (activeJobs.has(id)) return
  activeJobs.add(id)
  const { jobs } = await getStores()
  try {
    const job = (await jobs.read()).jobs.find((j) => j.id === id)
    if (!job || job.status !== 'pending') return
    await jobs.update((d) => { const j = d.jobs.find((x) => x.id === id); j.status = 'running'; j.attempts += 1; j.leaseUntil = Date.now() + 30000 })
    const fields = parseResumeText(job.input.text)
    const modules = fields.map((f) => ({ id: 'm_' + f.key, title: f.key, summary: f.value, items: [], enabled: true }))
    if ((await jobs.read()).jobs.find((j) => j.id === id)?.status === 'cancelled') return
    const version = await createVersion({ name: '解析 ' + job.createdAt.slice(0, 16), note: '简历规则解析，待人工确认', modules, source: 'parse', actor: job.actor, jobId: id })
    await jobs.update((d) => {
      const j = d.jobs.find((x) => x.id === id)
      j.status = 'completed'; j.finishedAt = new Date().toISOString(); j.leaseUntil = null
      j.result = { fileName: job.input.fileName, fields, modules, versionId: version.id, engine: 'local-rules', extractedAt: j.finishedAt }
    })
  } catch (error) {
    await jobs.update((d) => { const j = d.jobs.find((x) => x.id === id); if (j && j.status !== 'cancelled') { j.status = 'failed'; j.error = error.message; j.finishedAt = new Date().toISOString() } })
  } finally { activeJobs.delete(id) }
}

route('POST', '/api/jobs/:id/retry', async ({ req, res, params }) => {
  requireRole(await getSession(req))
  const { jobs } = await getStores()
  await jobs.update((d) => {
    const job = d.jobs.find((j) => j.id === params.id)
    if (!job || job.status !== 'failed' || !job.input?.text) throw Object.assign(new Error('仅支持重试保留输入的失败任务'), { status: 409 })
    job.status = 'pending'; job.error = null
  })
  setTimeout(() => { void runJob(params.id) }, 500)
  sendJson(res, 202, { id: params.id, status: 'pending' })
})
route('POST', '/api/jobs/:id/cancel', async ({ req, res, params }) => {
  requireRole(await getSession(req))
  const { jobs } = await getStores()
  await jobs.update((d) => {
    const job = d.jobs.find((j) => j.id === params.id)
    if (!job || activeJobs.has(params.id) || !['pending', 'failed'].includes(job.status)) throw Object.assign(new Error('任务已执行，请刷新结果；待执行任务可取消'), { status: 409 })
    job.status = 'cancelled'; job.finishedAt = new Date().toISOString()
  })
  sendJson(res, 200, { id: params.id, status: 'cancelled' })
})

route('GET', '/api/jobs/:id', async ({ req, res, reqId, params }) => {
  requireRole(await getSession(req))
  const { jobs } = await getStores()
  const data = await jobs.read()
  const job = data.jobs.find((j) => j.id === params.id)
  if (!job) return sendError(res, 404, 'NOT_FOUND', '任务不存在', reqId)
  sendJson(res, 200, job)
})

route('GET', '/api/jobs', async ({ req, res }) => {
  requireRole(await getSession(req))
  const { jobs } = await getStores()
  const data = await jobs.read()
  sendJson(res, 200, data.jobs.slice(0, 100))
})

function parseResumeText(raw) {
  const textValue = raw ?? ''
  const email = textValue.match(/\b[^\s@]+@[^\s@]+\.[^\s@]{2,}\b/)?.[0] ?? null
  const phone = textValue.match(/\b1[3-9]\d{9}\b/)?.[0] ?? null
  const edu = /(硕士|本科|博士|研究生|在读)/.test(textValue)
  const skills = ['RAG', 'Agent', 'React', 'FastAPI', 'Python', 'TypeScript', '评测', 'LLM', 'pgvector', 'Docker']
    .filter((s) => new RegExp(s, 'i').test(textValue))
  const metrics = (textValue.match(/[\d.]+\s?(%|w|万|倍|ms|s)/gi) ?? []).slice(0, 12)
  const projectCount = (textValue.match(/项目/g) ?? []).length
  return [
    { key: '邮箱', value: email ?? '未识别', confidence: email ? 99 : 40 },
    { key: '手机', value: phone ?? '未识别', confidence: phone ? 98 : 40 },
    { key: '学历', value: edu ? '识别到学历/在读信息' : '未识别', confidence: edu ? 92 : 45 },
    { key: '技能标签', value: skills.length ? skills.join('、') : '未识别', confidence: skills.length ? 88 : 40 },
    { key: '量化指标', value: metrics.length ? metrics.join('、') : '未识别', confidence: metrics.length ? 84 : 40 },
    { key: '项目提及', value: `${projectCount} 处`, confidence: projectCount ? 80 : 40 },
  ].map(({ confidence, ...field }) => {
    const terms = field.key === '邮箱' ? [email] : field.key === '手机' ? [phone] : field.key === '学历' ? (textValue.match(/硕士|本科|博士|研究生|在读/g) ?? []) : field.key === '技能标签' ? skills : field.key === '量化指标' ? metrics : projectCount ? ['项目'] : []
    const evidence = textValue.split(/\r?\n/).filter((line) => terms.some((term) => term && line.includes(term))).join('\n').slice(0, 1000)
    return { ...field, engine: 'local-rules', matched: !!evidence, evidence, rule: '文本规则命中，待人工核对；不代表统计置信度', confidence: null }
  })
}

route('POST', '/api/resume/parse', async ({ req, res }) => {
  const session = requireRole(await getSession(req))
  const body = object(await readJson(req, 2 * 1024 * 1024))
  const raw = text(body.text ?? body.content ?? '', { field: '简历文本', min: 10, max: 60000 })
  const { jobs } = await getStores()
  const fingerprint = createHash('sha256').update(session.user + '|' + raw).digest('hex')
  const job = await jobs.update((d) => {
    const previous = d.jobs.find((j) => j.fingerprint === fingerprint && ['pending', 'running', 'completed'].includes(j.status))
    if (previous) return previous
    const item = { id: 'job_' + randomBytes(12).toString('hex'), type: 'resume.parse', fingerprint, actor: session.user, status: 'pending', attempts: 0, input: { text: raw, fileName: String(body.fileName || 'resume.txt').slice(0, 120) }, createdAt: new Date().toISOString(), result: null, error: null }
    d.jobs.unshift(item); d.jobs = d.jobs.slice(0, 500); return item
  })
  setTimeout(() => { void runJob(job.id) }, 300)
  await audit(session.user, 'resume.parse', job.id, null, { status: job.status })
  sendJson(res, 202, job)
})

/* --------------------------------- backups -------------------------------- */

route('POST', '/api/admin/backup', async ({ req, res }) => {
  const session = requireRole(await getSession(req), ROLE_ADMIN)
  const body = await readJson(req, 64 * 1024)
  const includeSensitive = body.includeSensitive === true
  await mkdir(BACKUP_DIR, { recursive: true })
  const snapshot = await encodeBackup(await backupSnapshot({ includeSensitive }))
  // 同一秒内多次备份不再互相覆盖
  const name = `backup-${snapshot.createdAt.replace(/[:.]/g, '-')}-${randomBytes(3).toString('hex')}.json`
  await writeFile(join(BACKUP_DIR, name), JSON.stringify(snapshot), 'utf8')
  await audit(session.user, 'backup.create', name, null, { includeSensitive })
  sendJson(res, 201, { id: name, createdAt: snapshot.createdAt, bytes: JSON.stringify(snapshot).length, includeSensitive })
})

route('GET', '/api/admin/backup', async ({ req, res }) => {
  requireRole(await getSession(req), ROLE_ADMIN)
  await mkdir(BACKUP_DIR, { recursive: true })
  const names = (await readdir(BACKUP_DIR)).filter((n) => n.endsWith('.json')).sort().reverse()
  const items = []
  for (const name of names.slice(0, 50)) {
    const full = join(BACKUP_DIR, name)
    try {
      const info = await stat(full)
      let createdAt = null
      let entries = 0
      try {
        const content = JSON.parse(await readFile(full, 'utf8'))
        createdAt = content.createdAt ?? null
        entries = Object.keys(content.snapshot ?? {}).length
      } catch { /* 单个损坏文件不影响整个列表 */ }
      items.push({ id: name, createdAt, entries, bytes: info.size, status: createdAt ? '成功' : '损坏' })
    } catch { /* 文件可能在列举后被删除 */ }
  }
  sendJson(res, 200, items)
})

route('POST', '/api/admin/backup/:id/restore', async ({ req, res, reqId, params }) => {
  const session = requireRole(await getSession(req), ROLE_ADMIN)
  // BE-06：只接受本服务生成的备份文件名，防止读取任意 JSON
  if (!/^backup-[\w.-]+\.json$/.test(params.id) || params.id.includes('..')) return sendError(res, 404, 'NOT_FOUND', '备份不存在', reqId)
  const full = join(BACKUP_DIR, params.id)
  if (!existsSync(full)) return sendError(res, 404, 'NOT_FOUND', '备份不存在', reqId)
  const content = decodeBackup(JSON.parse(await readFile(full, 'utf8')))
  // 恢复前先落一份完整安全快照，恢复失败时 store 内部还会做文件级回滚。
  const pre = await encodeBackup(await backupSnapshot({ includeSensitive: true }))
  const preName = `backup-prerestore-${pre.createdAt.replace(/[:.]/g, '-')}-${randomBytes(3).toString('hex')}.json`
  await writeFile(join(BACKUP_DIR, preName), JSON.stringify(pre), 'utf8')
  await restoreBackup(content)
  // 恢复后：问答索引与聚合缓存必须失效，否则会继续用旧内容/旧数字
  invalidate()
  const { clearAnalyticsCache } = await import('../lib/hits.mjs')
  clearAnalyticsCache()
  await audit(session.user, 'backup.restore', params.id, null, { preRestoreId: preName })
  sendJson(res, 200, { ok: true, restoredAt: new Date().toISOString(), preRestoreId: preName })
})

/* --------------------------------- metrics -------------------------------- */

route('GET', '/api/admin/metrics', async ({ req, res }) => {
  requireRole(await getSession(req), ROLE_ADMIN)
  const stores = await getStores()
  const audited = await stores.audit.read()
  const jobs = await (await stores.jobs).read()
  sendJson(res, 200, {
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    node: process.version,
    pid: process.pid,
    dataDir: env.dataDir,
    auditEvents: audited.logs.length,
    recentAudit: audited.logs.slice(0, 10),
    jobs: { total: jobs.jobs.length, dead: jobs.jobs.filter((j) => ['dead', 'failed'].includes(j.status)).length },
    model: { configured: Boolean(env.ai.apiKey && env.ai.baseUrl), model: env.ai.model },
  })
})

/* ---------------------------------- OG 图 --------------------------------- */

const escapeXml = (s) =>
  String(s ?? '').replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]))

function wrapTitle(title, perLine = 16) {
  const lines = []
  let rest = title
  while (rest.length > perLine && lines.length < 3) {
    lines.push(rest.slice(0, perLine))
    rest = rest.slice(perLine)
  }
  if (rest) lines.push(rest)
  return lines
}

export function articleOgSvg(article) {
  const lines = wrapTitle(article.title)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#fffdf5"/>
  <rect x="0" y="0" width="1200" height="630" fill="none" stroke="#101010" stroke-width="10"/>
  <rect x="64" y="64" width="168" height="44" rx="22" fill="#c9f56b" stroke="#101010" stroke-width="3"/>
  <text x="148" y="94" font-family="monospace" font-size="20" text-anchor="middle" fill="#101010">${escapeXml(article.category)}</text>
  ${lines
      .map((l, i) => `<text x="64" y="${210 + i * 86}" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="72" font-weight="800" fill="#101010">${escapeXml(l)}</text>`)
      .join('\n  ')}
  <text x="64" y="520" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="26" fill="#555">${escapeXml(article.abstract ?? '').slice(0, 46)}</text>
  <text x="64" y="580" font-family="monospace" font-size="20" fill="#888">WYX.SPACE · ${escapeXml(article.date ?? '')} · ${escapeXml(article.readMin ?? 0)} min</text>
  <rect x="980" y="470" width="156" height="96" rx="18" fill="#101010"/>
  <text x="1058" y="532" font-family="monospace" font-size="30" text-anchor="middle" fill="#c9f56b">WYX</text>
</svg>`
}

route('GET', '/api/og/:file', async ({ res, params, reqId }) => {
  const id = params.file.replace(/\.svg$/i, '')
  const { content } = await getStores()
  const data = await content.read()
  const article = (data.articles ?? []).find((a) => a.id === id)
  if (!article) return sendError(res, 404, 'NOT_FOUND', '文章不存在', reqId)
  res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400' })
  res.end(articleOgSvg(article))
})

/* --------------------------------- openapi -------------------------------- */

const openapi = {
  openapi: '3.1.0',
  info: { title: 'WYX.SPACE API', version: '1.0.0', description: '个人站内容、审核、文件、埋点与 AI 网关。' },
  servers: [{ url: '/api' }, { url: '/api/v1' }],
  components: {
    schemas: {
      Error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' }, requestId: { type: 'string' } }, required: ['code', 'message', 'requestId'] },
    },
  },
  paths: {
    '/auth/login': {
      post: { summary: '登录（HttpOnly Cookie）', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['user', 'password'], properties: { user: { type: 'string' }, password: { type: 'string' } } } } } }, responses: { 200: { description: '会话' }, 401: { description: '账号或密码错误', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } } } },
      '/auth/logout': { post: { summary: '退出登录', responses: { 200: { description: '已清除 Cookie' } } } },
      '/auth/session': { get: { summary: '当前会话', responses: { 200: { description: '会话' }, 401: { description: '未登录' } } } },
      '/content/{domain}': { get: { summary: '读内容（只返回 published）', parameters: [{ name: 'domain', in: 'path', required: true, schema: { type: 'string' } }, { name: 'cursor', in: 'query', schema: { type: 'string' } }, { name: 'limit', in: 'query', schema: { type: 'integer', maximum: 100 } }], responses: { 200: { description: '数组或分页对象' }, 304: { description: 'ETag 未变化' } } } },
      '/content/{domain}/{id}': {
        put: {
          summary: '更新内容（If-Match 乐观锁）',
          parameters: [{ name: 'domain', in: 'path', required: true, schema: { type: 'string' } }, { name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'If-Match', in: 'header', schema: { type: 'string' } }, { name: 'Idempotency-Key', in: 'header', schema: { type: 'string' } }],
          responses: { 200: { description: '新 version' }, 409: { description: '版本冲突', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } } },
        },
      },
      '/content/{domain}/{id}/status': { post: { summary: '状态机 draft→pending→published→hidden', responses: { 200: { description: '新状态' }, 422: { description: '非法迁移' } } } },
      '/guestbook': {
        get: { summary: '公共留言（published）', parameters: [{ name: 'cursor', in: 'query', schema: { type: 'string' } }, { name: 'limit', in: 'query', schema: { type: 'integer' } }], responses: { 200: { description: '分页' } } },
        post: { summary: '提交留言（进 pending）', responses: { 201: { description: '待审核' }, 429: { description: '频率限制' } } },
      },
      '/guestbook/{id}/approve': { post: { summary: '审核通过（幂等）', responses: { 200: { description: '已发布' } } } },
      '/files/sign': { post: { summary: '直传签名', responses: { 200: { description: '上传地址与有效期' } } } },
      '/files/share': { post: { summary: '分享短链（密码 / 过期）', responses: { 201: { description: 'token' } } } },
      '/files/download/{token}': { get: { summary: '下载（Range / 密码）', responses: { 200: { description: '文件流' }, 404: { description: '失效' }, 401: { description: '需要密码' } } } },
      '/track': { post: { summary: '埋点（IP 哈希）', responses: { 202: { description: '已记录' } } } },
      '/analytics/summary': { get: { summary: '日聚合（缓存 5 分钟）', responses: { 200: { description: 'summary' } } } },
      '/ai/chat': {
        post: {
          summary: 'AI 对话（SSE：delta / done / error）',
          requestBody: { required: true, content: { 'application/json': { schema: { type: 'object' } } } },
          responses: { 200: { description: 'text/event-stream' }, 429: { description: '额度或频率限制' }, 503: { description: '模型不可用' } },
        },
      },
      '/ai/feedback': {
        get: { summary: '反馈列表（admin）', responses: { 200: { description: '列表' } } },
        post: { summary: '👍/👎 反馈', responses: { 201: { description: '已记录' } } },
      },
      '/ai/feedback/{id}': { patch: { summary: '标记反馈已审阅', responses: { 200: { description: '反馈' } } } },
      '/ai/prompts': { get: { summary: 'Prompt 版本' }, post: { summary: '新建 Prompt' } },
      '/ai/prompts/{id}': { put: { summary: '编辑并升版本' }, delete: { summary: '删除 Prompt' } },
      '/ai/prompts/{id}/rollback': { post: { summary: '回滚上一版', responses: { 200: { description: '新版本号' } } } },
      '/ai/usage': { get: { summary: '真实用量（admin）', responses: { 200: { description: '按日 / 按模型' } } } },
      '/ai/models': { get: { summary: '模型列表' }, post: { summary: '登记模型' } },
      '/ai/models/{id}': { patch: { summary: '启停 / 设为默认' }, delete: { summary: '删除模型' } },
      '/ai/eval': { get: { summary: '评测报告', responses: { 200: { description: '报告 JSON' } } } },
      '/resume/parse': { post: { summary: '简历解析任务', responses: { 202: { description: 'job id' } } } },
      '/jobs/{id}': { get: { summary: '任务状态（pending/running/completed/failed/cancelled）', responses: { 200: { description: 'job' } } } },
      '/admin/backup': { get: { summary: '备份列表' }, post: { summary: '创建快照' } },
      '/admin/backup/{id}/restore': { post: { summary: '恢复快照', responses: { 200: { description: '已恢复' } } } },
      '/admin/metrics': { get: { summary: '运行指标', responses: { 200: { description: 'metrics' } } } },
      '/admin/overview': { get: { summary: '后台总览', responses: { 200: { description: 'overview' } } } },
      '/admin/password': { post: { summary: '修改密码', responses: { 200: { description: 'ok' }, 401: { description: '密码错误' } } } },
      '/admin/security': { get: { summary: '安全信息', responses: { 200: { description: 'security' } } } },
      '/admin/sessions': { get: { summary: '会话列表', responses: { 200: { description: 'sessions' } } } },
      '/admin/sessions/{id}': { delete: { summary: '撤销会话', responses: { 200: { description: 'ok' }, 422: { description: '不能撤销当前会话' } } } },
      '/admin/audit': { get: { summary: '审计日志', responses: { 200: { description: 'audit' } } } },
      '/admin/report': { post: { summary: '生成周报（规则，非模型）', responses: { 200: { description: 'report' } } } },
      '/admin/resume': { get: { summary: '简历模块与版本', responses: { 200: { description: 'resume' } } } },
      '/admin/resume/modules': { put: { summary: '保存简历模块', responses: { 200: { description: 'modules' } } } },
      '/admin/resume/versions': { post: { summary: '创建简历版本', responses: { 201: { description: 'version' } } } },
      '/admin/resume/versions/{id}/restore': { post: { summary: '恢复简历版本', responses: { 200: { description: 'modules' } } } },
      '/admin/resume/versions/{id}': { delete: { summary: '删除简历版本', responses: { 200: { description: 'ok' } } } },
      '/admin/backup/{id}': { delete: { summary: '删除备份', responses: { 200: { description: 'ok' } } } },
      '/og/{file}.svg': { get: { summary: '文章专属 OG 图', responses: { 200: { description: 'image/svg+xml' } } } },
    },
  }

}
route('GET', '/api/openapi.json', async ({ res }) => {
  const spec = structuredClone(openapi)
  spec.components.schemas.ContentMutation = { type: 'object', required: ['id', 'version'], properties: { id: { type: 'string' }, version: { type: 'integer', minimum: 1 }, status: { enum: ['draft', 'pending', 'published', 'hidden'] } } }
  spec.components.schemas.Job = { type: 'object', required: ['id', 'status'], properties: { id: { type: 'string' }, status: { enum: ['pending', 'running', 'completed', 'failed', 'cancelled'] }, error: { type: ['string', 'null'] }, result: { type: ['object', 'null'] } } }
  spec.components.schemas.Chat = { type: 'object', required: ['answer', 'source', 'sessionId'], properties: { answer: { type: 'string' }, source: { enum: ['model', 'retrieval'] }, sessionId: { type: 'string' }, sessionToken: { type: 'string' }, messageId: { type: 'string' }, references: { type: 'array', items: { type: 'object' } }, degraded: { type: 'boolean' } } }
  const nested = spec.paths['/auth/login']
  for (const [key, value] of Object.entries(nested)) if (key.startsWith('/')) { spec.paths[key] = value; delete nested[key] }
  for (const row of routes.filter((r) => r.pattern.startsWith('/api/') && !r.pattern.startsWith('/api/v1/'))) {
    const path = row.pattern.slice(4).replace(/:([^/]+)/g, '{$1}')
    const method = row.method.toLowerCase()
    spec.paths[path] ??= {}
    spec.paths[path][method] ??= { summary: `${row.method} ${path}` }
    const op = spec.paths[path][method]
    op.parameters ??= row.keys.map((name) => ({ name, in: 'path', required: true, schema: { type: 'string' } }))
    op.responses ??= { 200: { description: '成功，响应结构以该接口契约为准' } }
    for (const code of [400, 401, 403, 409, 413, 422, 428, 429, 503]) op.responses[code] ??= { description: `HTTP ${code}`, content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } }
  }
  spec.components.securitySchemes = { cookie: { type: 'apiKey', in: 'cookie', name: 'wyx_session' }, bearer: { type: 'http', scheme: 'bearer' }, sessionToken: { type: 'apiKey', in: 'header', name: 'X-Session-Token' } }
  spec.components.schemas.Page = { type: 'object', required: ['items', 'total', 'nextCursor'], properties: { items: { type: 'array', items: { type: 'object' } }, total: { type: 'integer' }, nextCursor: { type: ['string', 'null'] } } }
  for (const [path, methods] of Object.entries(spec.paths)) for (const [method, op] of Object.entries(methods)) {
    if (path.startsWith('/admin/') || path.startsWith('/jobs')) op.security = [{ cookie: [] }, { bearer: [] }]
    if (path.startsWith('/content/') && ['put', 'delete', 'post'].includes(method) && path.includes('{id}')) {
      op.parameters = (op.parameters || []).filter((p) => p.name !== 'If-Match')
      op.parameters.push({ name: 'If-Match', in: 'header', required: true, schema: { type: 'string' }, description: '基准 version；缺失 428，冲突 409' })
    }
    if (path.startsWith('/ai/sessions/') || path === '/ai/feedback' && method === 'post') op.security = [{ sessionToken: [] }]
    const responseSchema = path === '/ai/chat' && method === 'post' ? 'Chat' : path === '/jobs/{id}' && method === 'get' ? 'Job' : path.startsWith('/content/') && ['put', 'post'].includes(method) && path.includes('{id}') ? 'ContentMutation' : null
    if (responseSchema) op.responses[200] = { description: '成功', content: { 'application/json': { schema: { $ref: '#/components/schemas/' + responseSchema } } } }
    if (path === '/content/{domain}' && method === 'get') op.description = 'page=1 或 /api/v1 返回 Page；summary=1 仅返回文章摘要。旧路径保留数组兼容。'
    if (path === '/ai/chat') op.description = 'SSE: phase → delta → done（含 messageId/source/references/sessionId）；error 或连接中断不算完成。缓冲模式通过证据校验后发送正文。'
    for (const response of Object.values(op.responses || {})) response.headers = { ...(response.headers || {}), 'X-Request-Id': { schema: { type: 'string' } } }
  }
  sendJson(res, 200, spec)
})

route('GET', '/healthz', async ({ res }) => sendJson(res, 200, { status: 'ok', uptime: Math.round((Date.now() - startedAt) / 1000) }))
route('GET', '/readyz', async ({ res }) => {
  const stores = await getStores()
  await stores.content.read()
  // BE-13：真的探一次目录可写，而不是只读缓存
  let writable = true
  try {
    await mkdir(resolve(env.dataDir, 'uploads'), { recursive: true })
    const probe = resolve(env.dataDir, `.readyz-${process.pid}.tmp`)
    await writeFile(probe, 'ok')
    await rm(probe, { force: true })
  } catch {
    writable = false
  }
  if (!writable) return sendError(res, 503, 'DATA_DIR_READONLY', '数据目录不可写', 'readyz')
  sendJson(res, 200, { status: 'ready', stores: Object.keys(stores).length, writable })
})
