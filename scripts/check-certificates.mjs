import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, writeFile, unlink, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
process.env.WYX_SKIP_API = '1'
const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false } })
const fixture = resolve('public/images/证书/__gallery_check__.png')
const output = resolve('doc/certificate-gallery')
const names = (await readdir('public/images/证书')).filter((name) => /\.(png|jpe?g|webp|avif|gif)$/i.test(name))
let browser
let fixtureCreated = false
const results = []
try {
  await mkdir(output, { recursive: true })
  await server.listen()
  browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Gallery test runs without the API"}' }))
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`, { waitUntil: 'networkidle' })
  const gallery = page.locator('.certificate-gallery')
  await gallery.scrollIntoViewIfNeeded()
  assert.equal(await page.locator('.certificate-card').count(), Math.min(6, names.length))
  await page.waitForFunction(() => [...document.querySelectorAll('.certificate-card img')].every((image) => image.complete && image.naturalWidth))
  await gallery.screenshot({ path: resolve(output, 'desktop.png') })
  results.push('Desktop gallery, six initial cards and successful preview images')
  const first = page.locator('.certificate-card').first()
  await first.click()
  const dialog = page.getByRole('dialog', { name: '证书大图' })
  await dialog.waitFor()
  await page.waitForFunction(() => document.querySelector('.certificate-image-stage img')?.naturalWidth > 0)
  await page.waitForFunction(() => document.querySelector('.certificate-image-stage img')?.classList.contains('is-ready'))
  await page.keyboard.press('ArrowLeft')
  assert.equal(await dialog.locator('[role=status]').first().textContent(), `${names.length} / ${names.length}`)
  await page.keyboard.press('ArrowRight')
  assert.equal(await dialog.locator('[role=status]').first().textContent(), `1 / ${names.length}`)
  await dialog.getByRole('button', { name: '放大证书' }).click()
  assert.equal(await dialog.locator('.is-zoomed').count(), 1)
  await dialog.getByRole('button', { name: '缩小证书' }).click()
  await dialog.getByRole('button', { name: '关闭', exact: true }).focus()
  await page.keyboard.press('Shift+Tab')
  assert(await dialog.getByRole('button', { name: '下一张证书' }).evaluate((element) => element === document.activeElement))
  await page.keyboard.press('Tab')
  assert(await dialog.getByRole('button', { name: '关闭', exact: true }).evaluate((element) => element === document.activeElement))
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  assert(await first.evaluate((element) => element === document.activeElement))
  results.push('Original image, wraparound arrows, zoom, focus trap, Escape and focus restoration')
  await gallery.getByRole('button', { name: `展开全部 ${names.length} 份` }).click()
  assert.equal(await page.locator('.certificate-card').count(), names.length)
  await gallery.getByRole('button', { name: '收起证书' }).click()
  assert.equal(await page.locator('.certificate-card').count(), 6)
  results.push('Expand and collapse collection')
  for (const width of [390, 320, 768]) {
    await page.setViewportSize({ width, height: 844 })
    await gallery.scrollIntoViewIfNeeded()
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow at ${width}`)
    if (width === 390) await gallery.screenshot({ path: resolve(output, 'mobile.png') })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await first.click()
  await dialog.waitFor()
  await dialog.locator('.certificate-viewer').dispatchEvent('touchstart', { touches: [{ identifier: 1, clientX: 280, clientY: 300 }] })
  await dialog.locator('.certificate-viewer').dispatchEvent('touchend', { changedTouches: [{ identifier: 1, clientX: 100, clientY: 310 }], touches: [] })
  assert.equal(await dialog.locator('[role=status]').first().textContent(), `2 / ${names.length}`)
  await page.waitForFunction(() => document.querySelector('.certificate-image-stage img')?.naturalWidth > 0)
  await page.waitForFunction(() => document.querySelector('.certificate-image-stage img')?.classList.contains('is-ready'))
  console.log('mobile image', await dialog.locator('.certificate-image-stage img').evaluate((el) => ({ rect: el.getBoundingClientRect().toJSON(), opacity: getComputedStyle(el).opacity, src: el.currentSrc })))
  await dialog.locator('.certificate-image-stage img').evaluate((el) => el.decode())
  await dialog.screenshot({ path: resolve(output, 'mobile-viewer.png') })
  await dialog.getByRole('button', { name: '关闭', exact: true }).click()
  results.push('320/390/768 widths without page overflow and mobile swipe navigation')
  await writeFile(fixture, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64'), { flag: 'wx' })
  fixtureCreated = true
  await page.waitForFunction((total) => document.querySelector('.certificate-count strong')?.textContent === String(total), names.length + 1)
  await unlink(fixture)
  fixtureCreated = false
  await page.waitForFunction((total) => document.querySelector('.certificate-count strong')?.textContent === String(total), names.length)
  results.push('Directory add/remove automatically refreshes gallery count')
  assert.equal(errors.length, 0, errors.join('\n'))
  await writeFile(resolve(output, 'checks.json'), JSON.stringify({ date: '2026-11-30', certificates: names.length, results }, null, 2))
  console.log(JSON.stringify(results, null, 2))
} finally {
  if (fixtureCreated) await unlink(fixture)
  await browser?.close()
  await server.close()
}
