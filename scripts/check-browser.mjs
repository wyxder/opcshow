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
  await page.waitForFunction(() => document.title.includes('晓叶'))
  await page.locator('xf-music-player').waitFor({ state: 'attached' })
  pageMetrics.push(await page.evaluate(() => ({ path: location.pathname, reducedMotion: true, resources: performance.getEntriesByType('resource').length, encodedBytes: performance.getEntriesByType('resource').reduce((n, r) => n + r.encodedBodySize, 0), domContentLoadedMs: performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd })))
  const homeFrames = await page.locator('iframe').evaluateAll((frames) => frames.map((frame) => frame.getAttribute('src') || ''))
  assert(homeFrames.length <= 1 && homeFrames.every((src) => src.includes('room') || src.startsWith('/')), `意外的 iframe: ${homeFrames.join(',')}`)
  results.push('reduced-motion static home')
  await page.goto(base + '/learn/rag-engineering', { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: /RAG 工程化/ }).waitFor()
  const fontButton = page.getByRole('button', { name: /切换正文字号/ })
  const fontBefore = await fontButton.innerText()
  await fontButton.click()
  assert.notEqual(await fontButton.innerText(), fontBefore)
  results.push('article direct detail and font-size toggle')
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
  await page.getByRole('heading', { name: '首页总览', exact: true }).waitFor()
  assert(!(await page.locator('body').innerText()).includes('生成 sitemap.xml'), '编辑账号不应进入 SEO 设置')
  await context.request.post(base + '/api/auth/logout')
  await page.reload({ waitUntil: 'networkidle' })
  assert(await page.locator('input[type="password"]').count())
  await loginAs('admin', 'Browser-Fixture-2026')
  await page.getByText('生成 sitemap.xml', { exact: true }).waitFor()
  assert.equal(await page.getByText('当前账号无权访问此模块', { exact: false }).count(), 0)
  await context.request.post(base + '/api/auth/logout')
  results.push('editor restricted route, logout reset and administrator switch')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + '/life/music', { waitUntil: 'networkidle' })
  assert(!errors.length, errors.join('\n'))
  results.push('mobile music render')

  // 桌面端：页面滚到底部时组件会给歌词栏加 .is-page-bottom-hidden，这里验证覆盖样式仍让它可见。
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(base, { waitUntil: 'networkidle' })
  const waitForMusicOverride = () => page.waitForFunction(
    () => {
      const nested = document.querySelector('xf-music-player')?.shadowRoot?.querySelector('music-player-box')
      return !!nested?.shadowRoot?.querySelector('.lyrics-control-box')
        && !!nested.shadowRoot.querySelector('style[data-wyx-music-overrides]')
    },
    null,
    { timeout: 10000 },
  )
  await waitForMusicOverride()
  await page.evaluate(() => {
    window.localStorage.removeItem('wyx.music-player-bottom-offset')
    window.scrollTo(0, document.documentElement.scrollHeight)
  })
  await page.reload({ waitUntil: 'networkidle' })
  await waitForMusicOverride()
  const lyricAtBottom = await page.evaluate(async () => {
    const host = document.querySelector('xf-music-player')
    const nested = host.shadowRoot.querySelector('music-player-box')
    const root = nested.shadowRoot
    const box = root.querySelector('.lyrics-control-box')
    const descriptor = Object.getOwnPropertyDescriptor(host, 'isPageBottomLyricsHidden')
    const forcedBefore = descriptor?.get ? descriptor.get.call(host) : host.isPageBottomLyricsHidden
    host.isPageBottomLyricsHidden = true
    box.classList.add('show-lyrics-control', 'is-page-bottom-hidden')
    await new Promise((resolve) => setTimeout(resolve, 450))
    const computed = getComputedStyle(box)
    const rect = box.getBoundingClientRect()
    return {
      forcedBefore,
      forcedAfter: host.isPageBottomLyricsHidden,
      hiddenClassStripped: !box.classList.contains('is-page-bottom-hidden'),
      hasWaveformGuard: !!root.querySelector('style[data-wyx-lyrics-keep]'),
      display: computed.display,
      pointerEvents: computed.pointerEvents,
      transform: computed.transform,
      inViewport: rect.top >= -1 && rect.bottom <= window.innerHeight + 1,
    }
  })
  assert.equal(lyricAtBottom.forcedBefore, false, '桌面端应强制 isPageBottomLyricsHidden 为 false，保证音频波浪继续渲染')
  assert.equal(lyricAtBottom.forcedAfter, false)
  assert(lyricAtBottom.hiddenClassStripped, '滚到底部时 is-page-bottom-hidden 应被剥离')
  assert(lyricAtBottom.hasWaveformGuard)
  assert.notEqual(lyricAtBottom.display, 'none')
  assert.notEqual(lyricAtBottom.pointerEvents, 'none')
  assert(lyricAtBottom.inViewport, `底部歌词栏滚到底部后不可见: ${JSON.stringify(lyricAtBottom)}`)
  results.push('desktop bottom lyrics stay visible with waveform at page bottom')

  // 桌面端：悬浮播放器可上下拖动，刷新后保留位置。
  const playerSelector = 'xf-music-player .music-player-box'
  await page.locator(playerSelector).waitFor({ state: 'visible' })
  const beforeDrag = await page.evaluate(() => Number.parseFloat(document.querySelector('xf-music-player').style.bottom) || 0)
  const playerBox = await page.locator(playerSelector).boundingBox()
  assert(playerBox)
  await page.mouse.move(playerBox.x + 250, playerBox.y + 60)
  await page.mouse.down()
  for (let step = 1; step <= 8; step += 1) {
    await page.mouse.move(playerBox.x + 250, playerBox.y + 60 - step * 15)
    await page.waitForTimeout(30)
  }
  await page.mouse.up()
  const afterDrag = await page.evaluate(() => Number.parseFloat(document.querySelector('xf-music-player').style.bottom) || 0)
  assert(afterDrag > beforeDrag + 80, `悬浮窗未上移: ${beforeDrag} -> ${afterDrag}`)
  await page.reload({ waitUntil: 'networkidle' })
  await waitForMusicOverride()
  const persistedOffset = await page.evaluate(() => Number.parseFloat(document.querySelector('xf-music-player').style.bottom) || 0)
  assert(Math.abs(persistedOffset - afterDrag) <= 1, `拖动位置未持久化: ${afterDrag} -> ${persistedOffset}`)
  results.push('desktop music widget vertical drag and persistence')

  // 移动端：底部歌词栏始终隐藏。
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + '/life/music', { waitUntil: 'networkidle' })
  await waitForMusicOverride()
  const mobileLyricDisplay = await page.evaluate(() => {
    const nested = document.querySelector('xf-music-player').shadowRoot.querySelector('music-player-box')
    const box = nested.shadowRoot.querySelector('.lyrics-control-box')
    box.classList.add('is-page-bottom-hidden')
    return getComputedStyle(box).display
  })
  assert.equal(mobileLyricDisplay, 'none')
  results.push('mobile bottom lyrics hidden')

  const normal = await browser.newContext({ reducedMotion: 'no-preference' })
  const room = await normal.newPage()
  await room.addInitScript(() => { window.__cspErrors = []; document.addEventListener('securitypolicyviolation', (e) => window.__cspErrors.push(e.effectiveDirective + ':' + e.blockedURI)) })
  await room.goto(base, { waitUntil: 'domcontentloaded' })
  // 房间页没有 room:ready 消息协议，改以 iframe 内 canvas 挂载 + WebGL 可用作为就绪判据。
  await room.waitForFunction(() => {
    const frame = document.querySelector('iframe[src*="room-3d"]')
    return !!frame?.contentDocument?.querySelector('canvas')
  }, null, { timeout: 45000 })
  assert(await room.evaluate(() => !!document.createElement('canvas').getContext('webgl2')))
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
