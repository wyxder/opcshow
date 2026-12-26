/**
 * 运行时 SEO 文件与 IndexNow 收录推送（design.md 2.2.2-H / 任务 9.3）。
 *
 * 优先读 settings.site，回退内容种子；只纳入 status=published 的文章。
 * 后台页面固定 noindex（在 robots 中 Disallow: /admin）。
 *
 * GET  /sitemap.xml          运行时 sitemap（真实前台路由）
 * GET  /rss.xml              运行时文章订阅源（后台发布后无需重新构建）
 * GET  /robots.txt           运行时 robots
 * GET  /indexnow-key.txt     IndexNow 验证文件
 * POST /api/admin/seo/indexnow  向 IndexNow 提交最新 URL
 */
import { randomBytes } from 'node:crypto'
import { getStores } from '../lib/store.mjs'
import { route } from '../lib/router.mjs'
import { readJson, sendError, sendJson } from '../lib/http.mjs'
import { audit, getSession, requireRole } from '../lib/auth.mjs'

const esc = (s) =>
  String(s ?? '').replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]))

/** 与 routes.json 保持一致的、真实可索引的前台静态路径。 */
const STATIC_PATHS = [
  '/',
  '/learn',
  '/work/toolbox',
  '/work/files',
  '/life/love',
  '/life/moments',
  '/life/travel',
  '/life/music',
  '/me/media',
  '/me/guestbook',
  '/me/friends',
]

async function siteInfo() {
  const { settings, content } = await getStores()
  const [saved, seed] = await Promise.all([settings.read(), content.read()])
  const site = saved.site ?? seed.siteMeta ?? {}
  const base = String(site.url || site.canonical || seed.siteMeta?.url || 'http://localhost').replace(/\/$/, '')
  return { site, base, data: seed, settings }
}

const publishedArticles = (data) => (data.articles ?? []).filter((a) => a.status === 'published')
const articleUrl = (base, id) => `${base}/learn/${encodeURIComponent(id)}`

const urlEntry = (base, path, lastmod) =>
  `  <url><loc>${esc(base + path)}</loc>${lastmod ? `<lastmod>${esc(String(lastmod).slice(0, 10))}</lastmod>` : ''}</url>`

route('GET', '/sitemap.xml', async ({ res }) => {
  const { base, data } = await siteInfo()
  const entries = STATIC_PATHS.map((p) => urlEntry(base, p))
  for (const it of publishedArticles(data)) entries.push(urlEntry(base, `/learn/${encodeURIComponent(it.id)}`, it.updatedAt || it.date))
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`
  res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' })
  res.end(xml)
})

route('GET', '/rss.xml', async ({ res }) => {
  const { site, base, data } = await siteInfo()
  const cdata = (s) => `<![CDATA[${String(s ?? '').replace(/]]>/g, ']]]]><![CDATA[>')}]]>`
  const articles = publishedArticles(data)
    .slice()
    .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))
  const items = articles
    .map((a) => {
      const link = articleUrl(base, a.id)
      const pubDate = new Date(a.date ?? Date.now()).toUTCString()
      return `    <item>\n      <title>${esc(a.title)}</title>\n      <link>${esc(link)}</link>\n      <guid isPermaLink="true">${esc(link)}</guid>\n      <category>${esc(a.category ?? '工程手记')}</category>\n      <pubDate>${pubDate}</pubDate>\n      <description>${cdata(a.abstract ?? '')}</description>\n    </item>`
    })
    .join('\n')
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n    <title>${esc(site.title ?? 'WYX.SPACE')}</title>\n    <link>${esc(base)}/</link>\n    <description>${esc(site.description ?? '')}</description>\n    <language>zh-CN</language>\n    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>\n    <atom:link href="${esc(base)}/rss.xml" rel="self" type="application/rss+xml" />\n${items}\n  </channel>\n</rss>\n`
  res.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' })
  res.end(xml)
})

route('GET', '/robots.txt', async ({ res }) => {
  const { site, base } = await siteInfo()
  const blockIndex = site.robots && /noindex/i.test(String(site.robots))
  const lines = blockIndex
    ? ['User-agent: *', 'Disallow: /']
    : ['User-agent: *', 'Allow: /', 'Disallow: /admin', `Sitemap: ${base}/sitemap.xml`]
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=600' })
  res.end(lines.join('\n') + '\n')
})

route('GET', '/indexnow-key.txt', async ({ res }) => {
  const { site } = await siteInfo()
  const key = String(site.indexNowKey ?? '').trim()
  if (!key) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
    return res.end('indexnow key not initialized')
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(key)
})

route('POST', '/api/admin/seo/indexnow', async ({ req, res, reqId }) => {
  const session = requireRole(await getSession(req), ['admin'])
  await readJson(req, 64 * 1024)
  const { site, base, data, settings } = await siteInfo()
  if (!/^https?:\/\//i.test(base) || /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/i.test(base)) {
    return sendError(res, 422, 'SITE_URL_REQUIRED', '请先在系统设置 → SEO 配置公网 Canonical 域名，再提交收录', reqId)
  }

  let key = String(site.indexNowKey ?? '').trim()
  if (!/^[a-f0-9]{16,64}$/i.test(key)) {
    key = randomBytes(16).toString('hex')
    await settings.update((d) => {
      d.site = { ...(d.site ?? {}), indexNowKey: key, updatedAt: new Date().toISOString() }
      d.updatedAt = d.site.updatedAt
    })
  }

  const urlList = [
    ...STATIC_PATHS.map((p) => `${base}${p}`),
    ...publishedArticles(data).map((a) => articleUrl(base, a.id)),
  ]
  const keyLocation = `${base}/indexnow-key.txt`
  const endpoint = process.env.INDEXNOW_ENDPOINT || 'https://api.indexnow.org/indexnow'
  let upstreamStatus = 0
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: new URL(base).host, key, keyLocation, urlList }),
      signal: AbortSignal.timeout(12_000),
    })
    upstreamStatus = response.status
    if (!response.ok) throw new Error(`IndexNow HTTP ${response.status}`)
  } catch (err) {
    await audit(session.user, 'seo.indexnow.failed', 'indexnow', null, { error: err?.message ?? 'unknown', urls: urlList.length })
    return sendError(res, 502, 'INDEXNOW_FAILED', `收录推送失败：${err?.message ?? '网络不可用'}`, reqId)
  }

  await audit(session.user, 'seo.indexnow', 'indexnow', null, { urls: urlList.length, upstreamStatus })
  sendJson(res, 200, {
    ok: true,
    submitted: urlList.length,
    upstreamStatus,
    keyLocation,
    note: 'IndexNow 已接收；Bing / Yandex / Seznam 会异步抓取，实际收录以下游结果为准',
  })
})