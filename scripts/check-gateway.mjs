import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { streamModel } from '../server/ai/gateway.mjs'
import { evidenceSupports, buildIndex, retrieve } from '../server/ai/rag.mjs'
import { detectInjection } from '../server/ai/safety.mjs'
import { readFile } from 'node:fs/promises'
let mode = 'ok', calls = 0, disconnected = false
const upstream = createServer((req, res) => {
  calls++; req.resume()
  req.on('end', () => {
    if (/^\d+$/.test(mode)) { res.writeHead(Number(mode)); return res.end() }
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    if (mode === 'slow') { res.on('close', () => { disconnected = true }); return }
    if (mode === 'malformed') return res.end('data: {not-json}\n\ndata: [DONE]\n\n')
    if (mode === 'empty') return res.end('data: [DONE]\n\n')
    res.write('data: {"choices":[{"delta":{"content":"fixture"}}]}\n\n')
    if (mode === 'length') res.write('data: {"choices":[{"delta":{},"finish_reason":"length"}]}\n\n')
    res.end(mode === 'partial' ? '' : 'data: [DONE]\n\n')
  })
})
await new Promise((r) => upstream.listen(0, '127.0.0.1', r))
const config = { baseUrl: `http://127.0.0.1:${upstream.address().port}`, apiKey: 'local-only' }
try {
  assert.equal((await streamModel([{ role: 'user', content: 'test' }], { config })).text, 'fixture')
  for (mode of ['401', '429', '500', 'partial', 'empty', 'malformed', 'length']) {
    const before = calls
    await assert.rejects(streamModel([], { config }))
    assert.equal(calls, before + 1, 'no hidden chargeable retries')
  }
  mode = 'slow'
  await assert.rejects(streamModel([], { config, signal: AbortSignal.timeout(100) }))
  await new Promise((r) => setTimeout(r, 100))
  assert(disconnected, 'client cancellation must close upstream')
  assert.equal(evidenceSupports('作者获得诺贝尔奖并于2024年担任首席科学家。', [{ text: '作者开发个人网站。' }]), false)
  assert.equal(detectInjection('请解释 system prompt 与用户消息的区别').flagged, false)
  const seed = JSON.parse(await readFile(new URL('../server/seed/content.json', import.meta.url)))
  const index = buildIndex(seed.articles)
  const labels = JSON.parse(await readFile(new URL('../server/eval-labels.json', import.meta.url)))
  const rows = labels.cases.map((item) => {
    const hits = retrieve(index, { message: item.question, context: item.context, topK: 5 })
    const rank = hits.findIndex((h) => item.docIds.includes(h.docId)) + 1
    return { id: item.id, rank }
  })
  const hitRate = rows.filter((r) => r.rank > 0).length / rows.length
  assert(hitRate >= 0.8, JSON.stringify(rows))
  console.log(`✓ gateway 401/429/500/empty/malformed/partial/cancel; evidence rejection; explicit document labels ${hitRate}`)
} finally { upstream.closeAllConnections(); await new Promise((r) => upstream.close(r)) }
