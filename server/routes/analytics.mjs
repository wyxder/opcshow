/**
 * 埋点与聚合（fx.md B-06）。
 *
 * POST /api/track                只落 path / referrer / sessionHash / stayMs，IP 存哈希
 * GET  /api/analytics/summary   按日聚合，缓存 5 分钟（admin）
 * POST /api/client-errors       前端错误（无 Sentry 环境下的自托管收集）
 */
import { route } from '../lib/router.mjs'
import { sendJson, sendError, readJson, rateLimit, clientIp, ipHash, sha256 } from '../lib/http.mjs'
import { getStores } from '../lib/store.mjs'
import { getSession, requireRole } from '../lib/auth.mjs'
import { text, integer, oneOf } from '../lib/validate.mjs'
import { pushHit, summaryCache, deviceFromUA } from '../lib/hits.mjs'

const CACHE_TTL_MS = 5 * 60 * 1000

/** 代理 / CDN 注入的国家或地区头；只读取国家级粗粒度，不保存 IP。 */
const COUNTRY_NAMES = {
  CN: '中国大陆', HK: '港澳台', MO: '港澳台', TW: '港澳台',
  JP: '日韩', KR: '日韩',
  SG: '东南亚', MY: '东南亚', TH: '东南亚', VN: '东南亚', ID: '东南亚', PH: '东南亚', KH: '东南亚', MM: '东南亚',
  IN: '南亚', PK: '南亚', BD: '南亚', NP: '南亚', LK: '南亚',
  GB: '欧洲', DE: '欧洲', FR: '欧洲', NL: '欧洲', ES: '欧洲', IT: '欧洲', SE: '欧洲', CH: '欧洲', PL: '欧洲',
  US: '美洲', CA: '美洲', BR: '美洲', MX: '美洲', AR: '美洲',
  AU: '大洋洲', NZ: '大洋洲',
  ZA: '非洲', EG: '非洲', NG: '非洲', KE: '非洲',
}
function regionFromHeaders(headers) {
  const raw = String(headers['cf-ipcountry'] ?? headers['x-vercel-ip-country'] ?? headers['x-geo-country'] ?? '').trim()
  if (!raw) return null
  const code = raw.slice(0, 2).toUpperCase()
  if (code === 'XX' || code === 'T1') return null
  return COUNTRY_NAMES[code] ?? '其他'
}

route('POST', '/api/track', async ({ req, res, reqId }) => {
  if ((await (await getStores()).settings.read()).site?.analytics === false) return sendJson(res, 202, { ok: true, disabled: true })
  if (!rateLimit(`track:${clientIp(req)}`, 120, 60 * 1000).ok) return sendError(res, 429, 'RATE_LIMITED', '埋点过于频繁', reqId)
  const body = await readJson(req, 32 * 1024)
  const path = text(body.path, { field: 'path', min: 1, max: 200 })
  const referrer = body.referrer ? text(body.referrer, { field: 'referrer', max: 300 }) : ''
  const sessionHash = typeof body.sessionHash === 'string' ? sha256(body.sessionHash).slice(0, 24) : null
  const stayMs = integer(body.stayMs ?? 0, { field: 'stayMs', min: 0, max: 24 * 3600 * 1000 })
  // BE-09：kind 显式区分页面与 AI 会话，不再靠 path 前缀猜
  const kind = oneOf(body.kind ?? 'page_view', ['page', 'ai', 'page_view', 'page_stay', 'ai_turn'], 'kind')
  const pageViewId = body.pageViewId ? text(body.pageViewId, { field: 'pageViewId', max: 100 }) : null
  // 访客地域：优先代理/CDN 注入的国家级地域头，其次浏览器时区；不保存原始 IP / 经纬度
  const timezone = body.timezone ? text(body.timezone, { field: 'timezone', max: 80 }) : null
  const region = regionFromHeaders(req.headers)
  // 只落设备类别（手机/平板/桌面），不保存原始 UA
  await pushHit({
    path,
    kind,
    pageViewId,
    referrer,
    sessionHash,
    stayMs,
    ipHash: ipHash(req),
    device: deviceFromUA(req.headers['user-agent']),
    timezone,
    region,
  })
  sendJson(res, 202, { ok: true })
})

route('POST', '/api/client-errors', async ({ req, res, reqId }) => {
  if (!rateLimit(`err:${clientIp(req)}`, 20, 60 * 1000).ok) return sendError(res, 429, 'RATE_LIMITED', '错误上报过于频繁', reqId)
  const body = await readJson(req, 32 * 1024)
  const message = text(body.message, { field: 'message', min: 1, max: 500 })
  const { analytics } = await getStores()
  await analytics.update((data) => {
    data.errors.unshift({
      id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      message,
      stack: typeof body.stack === 'string' ? body.stack.slice(0, 2000) : null,
      url: typeof body.url === 'string' ? body.url.slice(0, 300) : null,
      ipHash: ipHash(req),
      ts: new Date().toISOString(),
    })
    data.errors = data.errors.slice(0, 2000)
  })
  sendJson(res, 202, { ok: true })
})

route('GET', '/api/analytics/summary', async ({ req, res, reqId, url }) => {
  requireRole(await getSession(req), ['admin'])
  const window = url.searchParams.get('window') === '30d' ? 30 : 7
  const key = window === 30 ? '30d' : '7d'
  const hit = summaryCache.windows[key]
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return sendJson(res, 200, { ...hit.data, cached: true })

  const { analytics } = await getStores()
  const data = await analytics.read()
  const now = Date.now()
  const since = now - window * 86400000
  const allRows = data.hits.filter((h) => new Date(h.ts).getTime() >= since)
  const rows = allRows.filter((h) => ['page', 'page_view'].includes(h.kind))

  const days = []
  for (let i = window - 1; i >= 0; i -= 1) {
    const d = new Date(now - i * 86400000).toISOString().slice(0, 10)
    const list = rows.filter((h) => h.ts.slice(0, 10) === d)
    days.push({
      date: d,
      pv: list.length,
      uv: new Set(list.map((h) => h.sessionHash ?? h.ipHash)).size,
      ai: allRows.filter((h) => h.ts.slice(0, 10) === d && ['ai', 'ai_turn'].includes(h.kind)).length,
    })
  }

  const pages = new Map()
  for (const h of rows) pages.set(h.path, (pages.get(h.path) ?? 0) + 1)
  const topPages = [...pages.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([path, pv]) => ({ path, pv, views: pv }))

  const totalPv = rows.length
  const totalUv = new Set(rows.map((h) => h.sessionHash ?? h.ipHash)).size
  const avgStay = rows.length ? Math.round(rows.reduce((s, h) => s + (h.stayMs ?? 0), 0) / rows.length / 1000) : 0

  const payload = {
    window: key,
    days,
    // X-01：同时给出前端类型（pv/uv/topPages[].views）与原始字段，双向兼容
    pv: totalPv,
    uv: totalUv,
    totalPv,
    totalUv,
    avgStaySec: avgStay,
    // 真实可算的两个指标：单页会话占比 = 跳出率；停留时长分桶 = 阅读深度
    bounceRate: (() => {
      const counts = new Map()
      for (const h of rows) {
        const k = h.sessionHash ?? h.ipHash
        if (k) counts.set(k, (counts.get(k) ?? 0) + 1)
      }
      const all = [...counts.values()]
      return all.length ? Math.round((all.filter((n) => n === 1).length / all.length) * 100) : 0
    })(),
    readDepth: (() => {
      const stays = rows.map((h) => h.stayMs ?? 0).filter((v) => v > 0)
      if (!stays.length) return []
      return [
        { label: '<10s', value: stays.filter((v) => v <= 10000).length },
        { label: '10-30s', value: stays.filter((v) => v > 10000 && v <= 30000).length },
        { label: '30-60s', value: stays.filter((v) => v > 30000 && v <= 60000).length },
        { label: '>60s', value: stays.filter((v) => v > 60000).length },
      ]
    })(),
    topPages,
    since: days[0]?.date ?? null,
    source: 'server',
    note: '真实站点指标 · 无 Cookie 埋点聚合',
    errors: data.errors.slice(0, 10),
    generatedAt: new Date().toISOString(),
    cached: false,
  }
  summaryCache.windows[key] = { at: Date.now(), data: payload }
  sendJson(res, 200, payload)
})
