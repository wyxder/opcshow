/**
 * 运行时 SEO 文件（design.md 2.2.2-H / 任务 9.3）。
 *
 * 优先读 settings.site，回退内容种子；只纳入 status=published 的文章 / 项目 / 动态。
 * 后台页面固定 noindex（在 robots 中 Disallow: /admin）。
 */
import { route } from '../lib/router.mjs'
import { getStores } from '../lib/store.mjs'

const esc = (s) =>
    String(s ?? '').replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]))

async function siteInfo() {
    const { settings, content } = await getStores()
    const [saved, seed] = await Promise.all([settings.read(), content.read()])
    const site = saved.site ?? seed.siteMeta ?? {}
    const base = String(site.url || 'http://localhost').replace(/\/$/, '')
    return { site, base, data: seed }
}

const urlEntry = (base, path, lastmod) =>
    `  <url><loc>${esc(base + path)}</loc>${lastmod ? `<lastmod>${esc(String(lastmod).slice(0, 10))}</lastmod>` : ''}</url>`

route('GET', '/sitemap.xml', async ({ res }) => {
    const { base, data } = await siteInfo()
    const entries = ['/', '/articles', '/projects', '/moments', '/about'].map((p) => urlEntry(base, p))
    const push = (list, prefix) => {
        for (const it of list ?? []) if (it.status === 'published') entries.push(urlEntry(base, `${prefix}/${it.id}`, it.updatedAt || it.date))
    }
    push(data.articles, '/articles')
    push(data.projects, '/projects')
    push(data.moments, '/moments')
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`
    res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' })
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