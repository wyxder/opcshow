import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const root = process.cwd()
const rows = []
const record = (name, data) => { const row = { name, ...data }; rows.push(row); const ok = name === 'avatar-month-budget-and-usage' ? row.avatarStatus === 429 && row.upstreamCalls === 0 && row.mainBudgetExceeded : !row.noStoreWasCached && row.offlineStatus === 503 && !row.cachedAdminReturned; if (!ok) throw new Error(JSON.stringify(row)); console.log('✓ ' + name) }
const dir = await mkdtemp(join(tmpdir(), 'wyx-fx2-edge-'))
await writeFile(join(dir, 'ai.json'), JSON.stringify({ prompts: [], usage: [{ day: new Date().toISOString().slice(0, 10), source: 'model', ok: true, tokens: 100, model: 'local-fixture' }], sessions: [], cache: {}, feedback: [], quota: {}, models: [], settings: { monthlyTokenBudget: 1, dailyQuota: 20, perVisitorDailyLimit: 10 } }))
let upstreamCalls = 0
const upstream = createServer((req, res) => { upstreamCalls++; req.resume(); req.on('end', () => { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); res.end('data: {"choices":[{"delta":{"content":"local fixture"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n') }) })
await new Promise(r => upstream.listen(0, '127.0.0.1', r))
const port = 19800 + Math.floor(Math.random() * 150)
const base = `http://127.0.0.1:${port}`
const stubBase = `http://127.0.0.1:${upstream.address().port}`
const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', API_DATA_DIR: dir, ADMIN_PASS: 'Audit-Admin-Only-2026', EDITOR_PASS: 'Audit-Editor-Only-2026', IP_SALT: 'audit-isolated', AI_BASE_URL: stubBase, AI_API_KEY: 'local-fixture-only', AVATAR_AI_BASE_URL: stubBase, AVATAR_AI_API_KEY: 'local-fixture-only', AVATAR_TTS_BASE_URL: stubBase, AVATAR_STT_BASE_URL: stubBase, AVATAR_IMAGE_BASE_URL: stubBase, AVATAR_TTS_API_KEY: 'fixture', AVATAR_STT_API_KEY: 'fixture', AVATAR_IMAGE_API_KEY: 'fixture', AVATAR_FALLBACK_API_KEY: '', SILICONFLOW_API_KEY: '', MODELSCOPE_API_KEY: '', LOG_LEVEL: 'error' }
const api = spawn(process.execPath, ['server/index.mjs'], { cwd: root, env, stdio: 'ignore' })
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(base + '/healthz')).ok) break } catch {} await new Promise(r => setTimeout(r, 100)) }
  const call = (path, body) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) })
  const main = await (await call('/api/ai/chat', { message: 'RAG 切片怎么定？', stream: false })).json()
  const avatar = await call('/api/ai/avatar/chat', { messages: [{ role: 'user', content: 'hello' }] })
  const avatarText = await avatar.text()
  const data = JSON.parse(await readFile(join(dir, 'ai.json'), 'utf8'))
  record('avatar-month-budget-and-usage', { mainSource: main.source, mainBudgetExceeded: main.budgetExceeded, avatarStatus: avatar.status, avatarReachedStub: avatarText.includes('local fixture'), upstreamCalls, avatarUsageRecorded: data.usage.some(x => x.model !== 'local-fixture' && x.source === 'model'), visitorCounterKeys: Object.keys(data.quota).filter(k => !k.endsWith('|__all__')).length })
  assert.equal((await call('/api/ai/avatar/tts', { text: 'fixture' })).status, 429)
  assert.equal((await call('/api/ai/avatar/image', { imageUrl: 'data:image/png;base64,aGVsbG8=' })).status, 429)
  assert.equal((await fetch(base + '/api/ai/avatar/stt', { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: Buffer.from('fixture') })).status, 429)
  assert.equal(upstreamCalls, 0)
  console.log('✓ budget blocks TTS, STT and image before supplier calls')
} finally { api.kill(); upstream.close() }
const listeners = {}
const cache = new Map()
let online = true
let writes = 0
vm.runInNewContext(await readFile(resolve(root, 'public/sw.js'), 'utf8'), {
  URL, Response,
  self: { location: { origin: 'https://audit.example' }, addEventListener: (n, fn) => { listeners[n] = fn } },
  caches: { open: async () => ({ put: async (req, res) => { writes++; cache.set(req.url, res) } }), match: async req => cache.get(req.url)?.clone() },
  fetch: async () => { if (!online) throw new Error('offline'); return new Response('{"user":"fixture-admin"}', { headers: { 'Cache-Control': 'no-store' } }) },
})
const req = { method: 'GET', url: 'https://audit.example/api/auth/session', mode: 'cors' }
const dispatch = async () => { let result; listeners.fetch({ request: req, respondWith: p => { result = p } }); return result }
await (await dispatch()).text()
await new Promise(r => setTimeout(r, 0))
online = false
const offline = await dispatch()
record('service-worker-private-cache', { noStoreWasCached: writes > 0, offlineStatus: offline.status, cachedAdminReturned: (await offline.text()).includes('fixture-admin') })
console.log('AI budget and private cache checks passed')
