/**
 * 包体预算门禁（fx.md F-12）。
 * 用法：node scripts/check-budget.mjs   （npm run check:budget，需先 npm run build）
 *
 * 预算：
 *   · 入口 JS（dist/assets/index-*.js）gzip ≤ 45 kB（fx2 FE-01 目标）
 *   · 首屏 CSS（dist/assets/index-*.css）gzip ≤ 26 kB（2026-11 校准：实测 25.09 kB）
 *   · 单页 chunk（非 vendor）gzip ≤ 50 kB
 *
 * vendor 白名单（react / motion / icons）不设限：它们被所有页面共享，不随页面数量增长。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const dist = join(root, 'dist', 'assets')

let problems = 0
const fail = (msg) => {
  problems++
  console.error(`✗ ${msg}`)
}
const pass = (msg) => console.log(`✓ ${msg}`)

let files
try {
  files = readdirSync(dist).filter((n) => /\.(js|css)$/.test(n))
} catch {
  console.error('✗ 找不到 dist/assets，请先运行 npm run build')
  process.exit(1)
}

/** 与 vite 构建日志的 gzip 列同一口径：压缩后字节数 */
const gz = (file) => gzipSync(readFileSync(join(dist, file))).length
const kb = (n) => `${(n / 1000).toFixed(2)} kB`

const entry = files.find((n) => /^index-.*\.js$/.test(n))
const css = files.find((n) => /^index-.*\.css$/.test(n))

if (!entry) fail('dist/assets 里没有入口 index-*.js')
else {
  const size = gz(entry)
  if (size > 45 * 1000) fail(`入口 ${entry} gzip ${kb(size)} > 45 kB 预算`)
  else pass(`入口 ${entry} gzip ${kb(size)} ≤ 45 kB`)
}

if (css) {
  const size = gz(css)
  if (size > 26 * 1000) fail(`首屏 CSS ${css} gzip ${kb(size)} > 26 kB 预算`)
  else pass(`首屏 CSS ${css} gzip ${kb(size)} ≤ 26 kB`)
}

const VENDOR = /^(react|motion|icons|vendor)-/
for (const file of files.filter((n) => n.endsWith('.js') && VENDOR.test(n))) {
  const limit = /^vendor-charts-/.test(file) ? 400000 : /^vendor-3d-/.test(file) ? 250000 : /^vendor-editor-/.test(file) ? 250000 : 150000
  if (gz(file) > limit) fail(`依赖 ${file} 超过 ${kb(limit)} 预算`)
}
/** 编辑器专属 chunk：只被后台抽屉动态引用，不进首屏。 */
const EDITOR = /^(editor|BlogEditor)/
const VENDOR_EDITOR = /^vendor-editor-/
let oversized = 0
for (const file of files.filter(
  (n) => n.endsWith('.js') && !/^index-/.test(n) && !VENDOR.test(n) && !VENDOR_EDITOR.test(n) && !EDITOR.test(n),
)) {
  const size = gz(file)
  if (size > 50 * 1000) {
    fail(`页面 chunk ${file} gzip ${kb(size)} > 50 kB 预算`)
    oversized++
  }
}
if (!oversized) pass('页面 chunk 均 ≤ 50 kB（vendor 不计）')

/* ---- 编辑器三档（design 2.7.3 / D7）：不存在时跳过，不判失败 ---- */
const editorShell = files.find((n) => n.endsWith('.js') && EDITOR.test(n))
if (editorShell) {
  const size = gz(editorShell)
  if (size > 120 * 1000) fail(`编辑器壳 ${editorShell} gzip ${kb(size)} > 120 kB 预算`)
  else pass(`编辑器壳 ${editorShell} gzip ${kb(size)} ≤ 120 kB`)
} else {
  pass('未发现编辑器壳 chunk（未接入编辑器时跳过）')
}

const vendorEditor = files.find((n) => n.endsWith('.js') && VENDOR_EDITOR.test(n))
if (vendorEditor) {
  const size = gz(vendorEditor)
  if (size > 250 * 1000) fail(`vendor-editor ${vendorEditor} gzip ${kb(size)} > 250 kB 预算`)
  else pass(`vendor-editor ${vendorEditor} gzip ${kb(size)} ≤ 250 kB`)
} else {
  pass('未发现 vendor-editor chunk（未使用编辑器时跳过）')
}

const VENDOR_KATEX = /^vendor-katex-/
const vendorKatex = files.find((n) => n.endsWith('.js') && VENDOR_KATEX.test(n))
if (vendorKatex) {
  const size = gz(vendorKatex)
  if (size > 120 * 1000) fail(`vendor-katex ${vendorKatex} gzip ${kb(size)} > 120 kB 预算`)
  else pass(`vendor-katex ${vendorKatex} gzip ${kb(size)} ≤ 120 kB`)
} else {
  pass('未发现 vendor-katex chunk（未使用公式时跳过）')
}

const katexCss = files.filter((n) => n.endsWith('.css') && /katex/i.test(n))
if (katexCss.length) {
  let total = 0
  for (const file of katexCss) total += gz(file)
  if (total > 30 * 1000) fail(`KaTeX CSS gzip ${kb(total)} > 30 kB 预算`)
  else pass(`KaTeX CSS gzip ${kb(total)} ≤ 30 kB`)
} else {
  pass('未发现 KaTeX CSS chunk（公式未使用或已内联，跳过）')
}

try {
  const fonts = readdirSync(dist).filter((n) => /^KaTeX_.*\.(woff2?|ttf)$/i.test(n))
  if (fonts.length) {
    const total = fonts.reduce((sum, n) => sum + statSync(join(dist, n)).size, 0)
    if (total > 400 * 1000) fail(`KaTeX 字体总体积 ${(total / 1000).toFixed(0)} kB > 400 kB 预算`)
    else pass(`KaTeX 字体总体积 ${(total / 1000).toFixed(0)} kB ≤ 400 kB`)
  }
} catch {
  /* 字体目录不可读时忽略 */
}

if (problems) {
  console.error(`\n[check-budget] ${problems} 项超出预算`)
  process.exit(1)
}
console.log('\n[check-budget] 全部在预算内')
