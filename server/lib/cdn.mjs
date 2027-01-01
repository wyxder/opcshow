/**
 * CDN 缓存刷新：Cloudflare purge_cache 与通用 HTTP 刷新端点。
 * 未配置时明确 503，不把「记录刷新时间」伪装成真实刷新。
 */
import { getIntegrations, integrationSecret } from './integrations.mjs'

function notConfigured(message = 'CDN 未配置，请先在「系统设置 → 集成」填写凭据') {
  return Object.assign(new Error(message), { status: 503, code: 'CDN_NOT_CONFIGURED' })
}

async function cdnConfig() {
  const { cdn } = await getIntegrations()
  if (!cdn.provider) throw notConfigured()
  const token = await integrationSecret('cdn', 'token')
  if (!token) throw notConfigured('CDN Token 无法解密：请检查 MODEL_SECRET')
  return { ...cdn, token }
}

export async function verifyCdn() {
  const cfg = await cdnConfig()
  if (cfg.provider === 'cloudflare') {
    if (!cfg.zoneId) throw notConfigured('Cloudflare 需要填写 Zone ID')
    const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(cfg.zoneId)}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
      signal: AbortSignal.timeout(15000),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || data?.success === false) {
      throw Object.assign(new Error(`Cloudflare 验证失败：${data?.errors?.[0]?.message ?? `HTTP ${res.status}`}`), {
        status: 422,
        code: 'CDN_AUTH_FAILED',
      })
    }
    return { ok: true, provider: 'cloudflare', zone: data.result?.name ?? cfg.zoneId }
  }
  if (!/^https?:\/\//i.test(cfg.endpoint)) throw notConfigured('通用刷新端点必须是 http(s) URL')
  // 通用端点没有标准探活接口，这里只校验可达性（任意 <500 的响应视为可达）
  const res = await fetch(cfg.endpoint, {
    method: 'GET',
    headers: { Authorization: `Bearer ${cfg.token}` },
    signal: AbortSignal.timeout(15000),
  }).catch((err) => {
    throw Object.assign(new Error(`端点不可达：${err.message}`), { status: 502, code: 'CDN_UNREACHABLE' })
  })
  if (res.status >= 500) throw Object.assign(new Error(`端点返回 HTTP ${res.status}`), { status: 502, code: 'CDN_UNREACHABLE' })
  return { ok: true, provider: 'generic', note: '端点可达；实际刷新结果以首次刷新返回为准' }
}

export async function purgeCdn(urls = []) {
  const cfg = await cdnConfig()
  const list = [...new Set(urls.map((x) => String(x).trim()).filter(Boolean))]
  if (cfg.provider === 'cloudflare') {
    if (!cfg.zoneId) throw notConfigured('Cloudflare 需要填写 Zone ID')
    const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(cfg.zoneId)}/purge_cache`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(list.length ? { files: list } : { purge_everything: true }),
      signal: AbortSignal.timeout(20000),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || data?.success === false) {
      throw Object.assign(new Error(`Cloudflare 刷新失败：${data?.errors?.[0]?.message ?? `HTTP ${res.status}`}`), {
        status: 502,
        code: 'CDN_PURGE_FAILED',
      })
    }
    return { ok: true, provider: 'cloudflare', purged: list.length, mode: list.length ? 'files' : 'everything' }
  }
  if (!/^https?:\/\//i.test(cfg.endpoint)) throw notConfigured('通用刷新端点必须是 http(s) URL')
  const res = await fetch(cfg.endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ urls: list }),
    signal: AbortSignal.timeout(20000),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw Object.assign(new Error(`通用 CDN 刷新失败：HTTP ${res.status} ${text.slice(0, 200)}`), {
      status: 502,
      code: 'CDN_PURGE_FAILED',
    })
  }
  return { ok: true, provider: 'generic', purged: list.length }
}