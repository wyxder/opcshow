import { createServer, request as httpRequest } from 'node:http'
import { readFile, stat, mkdtemp, writeFile } from 'node:fs/promises'
import { resolve, join, extname } from 'node:path'
import { tmpdir } from 'node:os'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const root = resolve('dist'), dataDir = await mkdtemp(join(tmpdir(), 'wyx-browser-'))
const apiPort = 20700 + Math.floor(Math.random() * 200)
const api = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, PORT: String(apiPort), HOST: '127.0.0.1', API_DATA_DIR: dataDir, ADMIN_PASS: 'Browser-Fixture-2026', EDITOR_PASS: 'Browser-Editor-2026', LOG_LEVEL: 'error', COOKIE_SECURE: '0', NODE_ENV: 'test', AI_API_KEY: '', AVATAR_AI_API_KEY: '', AVATAR_FALLBACK_API_KEY: '', SILICONFLOW_API_KEY: '', MODELSCOPE_API_KEY: '' }, stdio: 'ignore' })
const headersText = await readFile(join(root, '_headers'), 'utf8')
const rules = []
for (const line of headersText.split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue
  if (!/^\s/.test(line)) rules.push({ path: line.trim(), headers: {} })
  else if (!line.trim().startsWith('!')) { const i = line.indexOf(':'); rules.at(-1).headers[line.slice(0, i).trim()] = line.slice(i + 1).trim() }
}
const staticServer = createServer(async (req, res) => {
  if (req.url.startsWith('/api/') || req.url === '/healthz') {
    const proxy = httpRequest({ hostname: '127.0.0.1', port: apiPort, path: req.url, method: req.method, headers: req.headers }, (up) => { res.writeHead(up.statusCode, up.headers); up.pipe(res) })
    proxy.on('error', () => { res.writeHead(503); res.end() }); req.pipe(proxy); return
  }
  try {
    const url = new URL(req.url, 'http://localhost'), path = decodeURIComponent(url.pathname)
    let file = resolve(root, '.' + path)
    if (!file.startsWith(root)) throw new Error('path')
    const info = await stat(file).catch(() => null)
    if (info?.isDirectory()) file = join(file, 'index.html')
    if (!info) file = join(root, 'index.html')
    const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
    for (const rule of rules) if (rule.path === '/*' || rule.path === path || (rule.path.endsWith('*') && path.startsWith(rule.path.slice(0, -1)))) for (const [key, value] of Object.entries(rule.headers)) res.setHeader(key, value)
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream'); res.end(await readFile(file))
  } catch { res.writeHead(404); res.end() }
})
await new Promise((r) => staticServer.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${staticServer.address().port}`
let browser
const results = []
const pageMetrics = []
try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(base + '/healthz')).ok) break } catch {} await new Promise((r) => setTimeout(r, 100)) }
  browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}), args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--enable-unsafe-swiftshader'] })
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage(), errors = []
  await context.addInitScript(() => { window.__cspErrors = []; document.addEventListener('securitypolicyviolation', (e) => window.__cspErrors.push(e.effectiveDirective + ':' + e.blockedURI)) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.getByText('晓叶的 AI 工作室 · 静态浏览', { exact: true }).waitFor()
  pageMetrics.push(await page.evaluate(() => ({ path: location.pathname, reducedMotion: true, resources: performance.getEntriesByType('resource').length, encodedBytes: performance.getEntriesByType('resource').reduce((n, r) => n + r.encodedBodySize, 0), domContentLoadedMs: performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd })))
  assert.equal(await page.locator('iframe').count(), 0)
  results.push('reduced-motion static home')
  await page.goto(base + '/learn/rag-engineering', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '收藏文章', exact: true }).click()
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '已收藏（本机）', exact: true }).waitFor()
  results.push('article direct detail and bookmark reload')
  await page.goto(base + '/ai', { waitUntil: 'networkidle' })
  pageMetrics.push(await page.evaluate(() => ({ path: location.pathname, reducedMotion: true, resources: performance.getEntriesByType('resource').length, encodedBytes: performance.getEntriesByType('resource').reduce((n, r) => n + r.encodedBodySize, 0), domContentLoadedMs: performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd })))
  assert(await page.evaluate(() => document.featurePolicy.allowsFeature('microphone')))
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow')
  const mic = await page.evaluate(async () => { const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const count = stream.getAudioTracks().length; stream.getTracks().forEach((t) => t.stop()); return count })
  assert.equal(mic, 1)
  results.push('AI microphone permission and noindex')
  const historyButton = page.getByRole('button', { name: /历史/ }).first()
  if (await historyButton.count()) {
    await historyButton.click()
    await page.getByRole('dialog').waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    results.push('avatar dialog Escape/focus lifecycle')
  }
  for (const theme of ['paper', 'lab', 'swiss', 'terminal', 'pop']) {
    await page.evaluate((name) => document.documentElement.setAttribute('data-theme', name), theme)
    assert(await page.evaluate(() => !!getComputedStyle(document.documentElement).getPropertyValue('--c-ink').trim()))
  }
  results.push('five theme token surfaces')
  await page.goto(base + '/admin', { waitUntil: 'networkidle' })
  assert(await page.locator('input[type="password"]').count())
  assert(!errors.length, errors.join('\n'))
  results.push('admin login render without page exceptions')
  const loginAs = async (user, password) => {
    const response = await context.request.post(base + '/api/auth/login', { data: { user, password } })
    assert.equal(response.status(), 200)
    await page.goto(base + '/admin/settings/seo', { waitUntil: 'networkidle' })
  }
  await loginAs('editor', 'Browser-Editor-2026')
  await page.getByRole('alert').filter({ hasText: '当前账号无权访问' }).waitFor()
  await context.request.post(base + '/api/auth/logout')
  await page.reload({ waitUntil: 'networkidle' })
  assert(await page.locator('input[type="password"]').count())
  await loginAs('admin', 'Browser-Fixture-2026')
  assert.equal(await page.getByText('当前账号无权访问此模块', { exact: false }).count(), 0)
  await context.request.post(base + '/api/auth/logout')
  results.push('editor restricted route, logout reset and administrator switch')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + '/life/music', { waitUntil: 'networkidle' })
  assert(!errors.length, errors.join('\n'))
  results.push('mobile music render')
  const normal = await browser.newContext({ reducedMotion: 'no-preference' })
  const room = await normal.newPage()
  await room.addInitScript(() => { window.__roomReady = false; window.__cspErrors = []; window.addEventListener('message', (e) => { if (e.origin === location.origin && e.data?.type === 'room:ready') window.__roomReady = true }); document.addEventListener('securitypolicyviolation', (e) => window.__cspErrors.push(e.effectiveDirective + ':' + e.blockedURI)) })
  await room.goto(base, { waitUntil: 'domcontentloaded' })
  await room.waitForFunction(() => window.__roomReady, { timeout: 45000 })
  assert.deepEqual(await room.evaluate(() => window.__cspErrors), [])
  for (const frame of room.frames()) assert.deepEqual(await frame.evaluate(() => window.__cspErrors || []), [])
  results.push('3D iframe WebGL ready under production CSP')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.setOffline(true)
  const offline = await page.evaluate(async () => { try { const r = await fetch('/api/auth/session'); return r.status } catch { return 0 } })
  assert([0, 503].includes(offline))
  await context.setOffline(false)
  results.push('offline private API never returns cached success')
  await writeFile('doc/fx2-browser-results.json', JSON.stringify({ generatedAt: new Date().toISOString(), localHeadersEmulation: true, metricsNote: '本机无压缩静态服务，热缓存可能影响资源统计；不是生产 Core Web Vitals。', pageMetrics, results, pageErrors: errors }, null, 2))
  console.log(results.map((r) => '✓ ' + r).join('\n'))
} finally { await browser?.close(); api.kill(); staticServer.closeAllConnections(); await new Promise((r) => staticServer.close(r)) }
