import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
const root = process.cwd()
const dir = await mkdtemp(join(tmpdir(), 'wyx-fx2-audit-'))
const seed = JSON.parse(await readFile(resolve(root, 'server/seed/content.json'), 'utf8'))
seed.moments = Array.from({ length: 105 }, (_, i) => ({ id: `audit-${i}`, status: 'published', version: 1, text: `audit ${i}`, media: [], comments: [], tags: [] }))
await writeFile(join(dir, 'content.json'), JSON.stringify(seed))
const port = 19200 + Math.floor(Math.random() * 500)
const base = `http://127.0.0.1:${port}`
const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', API_DATA_DIR: dir, ADMIN_PASS: 'Audit-Admin-Only-2026', EDITOR_PASS: 'Audit-Editor-Only-2026', IP_SALT: 'audit-isolated', LOG_LEVEL: 'error' }
for (const k of ['AI_BASE_URL', 'AI_API_KEY', 'AVATAR_AI_BASE_URL', 'AVATAR_AI_API_KEY', 'AVATAR_FALLBACK_API_KEY', 'SILICONFLOW_API_KEY', 'MODELSCOPE_API_KEY', 'AVATAR_TTS_API_KEY', 'AVATAR_STT_API_KEY', 'AVATAR_IMAGE_API_KEY']) env[k] = ''
const child = spawn(process.execPath, ['server/index.mjs'], { cwd: root, env, stdio: ['ignore', 'ignore', 'pipe'] })
let errLog = ''
child.stderr.on('data', x => { errLog += x })
const rows = []
const expected = { pagination: r => r.publicLength === 105 && r.total === 105, 'disabled-account-login': r => r.status === 401, 'demoted-existing-session': r => r.adminSettingsStatus === 401, 'ai-session-cache': r => r.sameIpWithoutToken === 404 && r.cacheHit && r.newSessionTokenReturned && r.cachedSessionRestorable === 200, 'default-backup-sensitive-fields': r => !r.containsPasswordHashes && !r.sessionsIncluded, 'trashed-file-share': r => r.downloadAfterTrashStatus === 404, 'analytics-page-and-stay': r => r.auditPageViews === 1 && r.totalPv === 1, 'malformed-route-encoding': r => r.response === 400 && r.healthAfter === 200 && r.processExitCode === null }
const record = (name, result) => { const row = { name, ...result }; rows.push(row); if (!expected[name]?.(row)) throw new Error('Regression failed: ' + JSON.stringify(row)); console.log('✓ ' + name) }
const request = async (path, { method = 'GET', body, cookie, headers } = {}) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(7000) })
  const raw = await res.text()
  let data
  try { data = JSON.parse(raw) } catch { data = raw }
  return { status: res.status, data, cookie: res.headers.get('set-cookie')?.split(';')[0] }
}
try {
  let ready = false
  for (let i = 0; i < 50; i++) {
    try { ready = (await request('/healthz')).status === 200 } catch {}
    if (ready) break
    await new Promise(r => setTimeout(r, 100))
  }
  if (!ready) throw new Error('isolated server unavailable')
  const admin = await request('/api/auth/login', { method: 'POST', body: { user: 'admin', password: env.ADMIN_PASS } })
  const ac = admin.cookie
  const pub = await request('/api/content/moments?page=1&limit=100')
  const page2 = await request('/api/content/moments?page=1&limit=100&cursor=' + pub.data.nextCursor)
  const adm = await request('/api/content/moments?scope=admin&limit=200', { cookie: ac })
  record('pagination', { seeded: 105, publicLength: pub.data.items.length + page2.data.items.length, adminLength: adm.data.items.length, total: adm.data.total, nextCursor: adm.data.nextCursor })
  const created = await request('/api/admin/users', { method: 'POST', cookie: ac, body: { user: 'audit-disabled', password: 'Audit-Disabled-Only-2026', role: 'editor' } })
  await request(`/api/admin/users/${created.data.id}`, { method: 'PATCH', cookie: ac, body: { active: false } })
  const disabledLogin = await request('/api/auth/login', { method: 'POST', body: { user: 'audit-disabled', password: 'Audit-Disabled-Only-2026' } })
  record('disabled-account-login', { status: disabledLogin.status })
  const elevated = await request('/api/admin/users', { method: 'POST', cookie: ac, body: { user: 'audit-demoted', password: 'Audit-Demoted-Only-2026', role: 'admin' } })
  const login = await request('/api/auth/login', { method: 'POST', body: { user: 'audit-demoted', password: 'Audit-Demoted-Only-2026' } })
  await request(`/api/admin/users/${elevated.data.id}`, { method: 'PATCH', cookie: ac, body: { role: 'editor' } })
  const oldPrivilege = await request('/api/admin/settings', { cookie: login.cookie })
  record('demoted-existing-session', { adminSettingsStatus: oldPrivilege.status })
  const first = await request('/api/ai/chat', { method: 'POST', body: { message: 'RAG 切片怎么定？', stream: false } })
  const sessionWithoutToken = await request(`/api/ai/sessions/${first.data.sessionId}`)
  const cached = await request('/api/ai/chat', { method: 'POST', body: { message: 'RAG 切片怎么定？', stream: false } })
  const cachedSession = await request(`/api/ai/sessions/${cached.data.sessionId}`, { headers: { 'X-Session-Token': cached.data.sessionToken } })
  const aiData = JSON.parse(await readFile(join(dir, 'ai.json'), 'utf8'))
  record('ai-session-cache', { sameIpWithoutToken: sessionWithoutToken.status, cacheHit: cached.data.cached, newSessionTokenReturned: Boolean(cached.data.sessionToken), cachedSessionRestorable: cachedSession.status, globalQuota: Object.entries(aiData.quota).find(([k]) => k.endsWith('|__all__'))?.[1] })
  const backup = await request('/api/admin/backup', { method: 'POST', cookie: ac, body: {} })
  const backupData = JSON.parse(await readFile(join(dir, 'backups', backup.data.id), 'utf8'))
  record('default-backup-sensitive-fields', { containsPasswordHashes: Boolean(backupData.snapshot.users), sessionsIncluded: Boolean(backupData.snapshot.sessions) })
  const ticket = await request('/api/files/sign', { method: 'POST', cookie: ac, body: { name: 'fx2-audit.txt', size: 12, contentType: 'text/plain' } })
  if (ticket.status === 200) {
    const uploadUrl = ticket.data.uploadUrl.startsWith('http') ? ticket.data.uploadUrl : base + ticket.data.uploadUrl
    const uploadedRes = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', Cookie: ac }, body: 'audit bytes\n' })
    const uploaded = await uploadedRes.json()
    const shared = await request('/api/files/share', { method: 'POST', cookie: ac, body: { fileId: uploaded.id } })
    const suffix = await request(shared.data.url, { headers: { Range: 'bytes=-3' } })
    assert.equal(suffix.status, 206); assert.equal(suffix.data, 'es\n')
    assert.equal((await request(shared.data.url, { headers: { Range: 'bytes=999-' } })).status, 416)
    assert.equal((await request(shared.data.url, { method: 'HEAD' })).status, 200)
    assert.equal((await request('/api/files?scope=admin', { cookie: ac })).data.find((f) => f.id === uploaded.id).downloads, 0)
    const locked = await request('/api/files/share', { method: 'POST', cookie: ac, body: { fileId: uploaded.id, password: 'test-password' } })
    assert.equal((await request(locked.data.url + '?password=test-password')).status, 401)
    const grant = await request('/api/files/share/' + locked.data.token + '/grant', { method: 'POST', body: { password: 'test-password' } })
    assert.equal(grant.status, 200)
    assert.equal((await request(locked.data.url, { cookie: grant.cookie })).status, 200)
    console.log('✓ suffix Range / 416 / HEAD / POST password grant / completed-download count')
    await request(`/api/files/${uploaded.id}`, { method: 'DELETE', cookie: ac })
    const token = shared.data.token || shared.data.url?.split('/').pop()
    const dl = await request(`/api/files/download/${token}`)
    record('trashed-file-share', { uploadStatus: uploadedRes.status, shareStatus: shared.status, downloadAfterTrashStatus: dl.status })
  } else record('trashed-file-share', { setupStatus: ticket.status, code: ticket.data.code })
  await request('/api/track', { method: 'POST', body: { path: '/audit-page', sessionHash: 'audit-session', kind: 'page_view', pageViewId: 'pv-test' } })
  await request('/api/track', { method: 'POST', body: { path: '/audit-page', sessionHash: 'audit-session', kind: 'page_stay', pageViewId: 'pv-test', stayMs: 12000 } })
  const stats = await request('/api/analytics/summary', { cookie: ac })
  record('analytics-page-and-stay', { auditPageViews: stats.data.topPages.find(x => x.path === '/audit-page')?.views, totalPv: stats.data.pv })
  const invalid = await request('/api/content/articles/%E0%A4%A').catch(e => ({ status: 'connection-failed' }))
  await new Promise(r => setTimeout(r, 200))
  const health = await request('/healthz').catch(e => ({ status: 'connection-failed' }))
  record('malformed-route-encoding', { response: invalid.status, processExitCode: child.exitCode, healthAfter: health.status, uriErrorObserved: errLog.includes('URIError') })
  const share = await request('/api/ai/shares', { method: 'POST', body: { profile: { name: '公开测试' }, voiceModel: { base64Audio: 'private' }, customAvatar: { originalUrl: 'private' } } })
  assert.equal(share.status, 201)
  const publicShare = await request('/api/ai/shares/' + share.data.id)
  assert.equal(JSON.stringify(publicShare.data).includes('private'), false)
  assert.equal((await request('/api/ai/shares/' + share.data.id, { method: 'DELETE' })).status, 403)
  assert.equal((await request('/api/ai/shares/' + share.data.id, { method: 'DELETE', headers: { 'X-Session-Token': share.data.revokeToken } })).status, 200)
  assert.equal((await request('/api/ai/shares/' + share.data.id)).status, 404)
  const feedback = await request('/api/ai/feedback', { method: 'POST', headers: { 'X-Session-Token': first.data.sessionToken }, body: { sessionId: first.data.sessionId, messageId: first.data.messageId, rating: 'down' } })
  assert([200, 201].includes(feedback.status))
  assert.equal((await request('/api/ai/sessions/' + first.data.sessionId, { method: 'DELETE' })).status, 403)
  assert.equal((await request('/api/ai/sessions/' + first.data.sessionId, { method: 'DELETE', headers: { 'X-Session-Token': first.data.sessionToken } })).status, 200)
  assert.equal((await request('/api/ai/sessions/' + first.data.sessionId, { headers: { 'X-Session-Token': first.data.sessionToken } })).status, 404)
  const article = await request('/api/content/articles/rag-engineering')
  assert.equal((await request('/api/content/articles/rag-engineering', { method: 'PUT', cookie: ac, body: { payload: { title: 'no version' } } })).status, 428)
  const update = () => request('/api/content/articles/rag-engineering', { method: 'PUT', cookie: ac, headers: { 'If-Match': String(article.data.version), 'Idempotency-Key': 'parallel-fixture' }, body: { payload: { title: '幂等验证' } } })
  const updated = await Promise.all([update(), update()])
  assert.equal(updated[0].status, 200); assert.deepEqual(updated[0].data, updated[1].data)
  assert.equal((await request('/api/content/articles/rag-engineering')).data.version, article.data.version + 1)
  const input = { text: '独立解析测试 test@example.invalid RAG React 硕士在读 项目', fileName: 'fixture.txt' }
  const jobs = await Promise.all([request('/api/resume/parse', { method: 'POST', cookie: ac, body: input }), request('/api/resume/parse', { method: 'POST', cookie: ac, body: input })])
  assert.equal(jobs[0].data.id, jobs[1].data.id)
  assert.equal((await request('/api/jobs/' + jobs[0].data.id + '/cancel', { method: 'POST', cookie: ac })).status, 200)
  const version = await request('/api/admin/resume/versions', { method: 'POST', cookie: ac, body: { name: '确认版本', modules: [{ id: 'test', title: '简介', summary: '已确认公开文本', items: [], enabled: true }] } })
  assert.equal((await request('/api/admin/resume/versions/' + version.data.id + '/publish', { method: 'POST', cookie: ac })).status, 200)
  assert((await request('/api/resume/public.md')).data.includes('已确认公开文本'))
  console.log('✓ share revocation / message feedback / mandatory versions / concurrent idempotency / duplicate jobs / resume publication')
  console.log('All regression checks passed')
} finally {
  child.kill()
}
