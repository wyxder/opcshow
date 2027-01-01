/**
 * 微信公众号：access_token 获取 + 草稿箱新增。
 *
 * 真实调用 api.weixin.qq.com；任何错误按上游 errcode/errmsg 原样返回。
 * WECHAT_API_BASE 可覆盖为本地 mock，便于离线验收。
 */
import { getIntegrations, integrationSecret } from './integrations.mjs'

const apiBase = () => (process.env.WECHAT_API_BASE || 'https://api.weixin.qq.com').replace(/\/$/, '')
const tokenCache = new Map()

function notConfigured(message = '微信公众号未配置，请先在「系统设置 → 集成」填写 AppID / AppSecret') {
  return Object.assign(new Error(message), { status: 503, code: 'WECHAT_NOT_CONFIGURED' })
}

async function wechatGet(path) {
  const res = await fetch(`${apiBase()}${path}`, { signal: AbortSignal.timeout(20000) })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw Object.assign(new Error(`微信接口 HTTP ${res.status}`), { status: 502, code: 'WECHAT_HTTP_ERROR' })
  if (data.errcode) {
    throw Object.assign(new Error(`微信接口错误 ${data.errcode}：${data.errmsg ?? ''}`), {
      status: data.errcode === 40164 || data.errcode === 40013 ? 422 : 502,
      code: 'WECHAT_API_ERROR',
      details: { errcode: data.errcode },
    })
  }
  return data
}

async function wechatPost(path, payload) {
  const res = await fetch(`${apiBase()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw Object.assign(new Error(`微信接口 HTTP ${res.status}`), { status: 502, code: 'WECHAT_HTTP_ERROR' })
  if (data.errcode) {
    throw Object.assign(new Error(`微信接口错误 ${data.errcode}：${data.errmsg ?? ''}`), {
      status: 422,
      code: 'WECHAT_API_ERROR',
      details: { errcode: data.errcode },
    })
  }
  return data
}

async function wechatConfig() {
  const { wechat } = await getIntegrations()
  if (!wechat.appId) throw notConfigured()
  const secret = await integrationSecret('wechat', 'appSecret')
  if (!secret) throw notConfigured('公众号 AppSecret 无法解密：请检查 MODEL_SECRET')
  return { ...wechat, secret }
}

export async function getAccessToken() {
  const cfg = await wechatConfig()
  const cached = tokenCache.get(cfg.appId)
  if (cached && cached.expiresAt > Date.now() + 60 * 1000) return cached.token
  const data = await wechatGet(
    `/cgi-bin/token?grant_type=client_credential&appid=${encodeURIComponent(cfg.appId)}&secret=${encodeURIComponent(cfg.secret)}`,
  )
  const token = data.access_token
  const expiresIn = Number(data.expires_in) || 7200
  if (!token) throw Object.assign(new Error('微信接口未返回 access_token'), { status: 502, code: 'WECHAT_TOKEN_MISSING' })
  tokenCache.set(cfg.appId, { token, expiresAt: Date.now() + expiresIn * 1000 })
  return token
}

export async function verifyWechat() {
  const cfg = await wechatConfig()
  await getAccessToken()
  return { ok: true, appId: cfg.appId, thumbConfigured: Boolean(cfg.thumbMediaId) }
}

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

function inline(value) {
  // 仅保留最基础的强调语法，其余全部转义，避免把不可信内容注入公众号 HTML
  return escapeHtml(value)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
}

/** 将结构化 Section[] 渲染成适合公众号的简单 HTML。 */
export function articleToHtml(article) {
  const out = []
  for (const section of article.sections ?? []) {
    if (section.title) out.push(`<h2>${inline(section.title)}</h2>`)
    if (section.lead) out.push(`<p>${inline(section.lead)}</p>`)
    for (const sub of section.subs ?? []) {
      if (sub.title) out.push(`<h3>${inline(sub.title)}</h3>`)
      for (const block of sub.blocks ?? []) {
        switch (block.t) {
          case 'p':
            out.push(`<p>${inline(block.v)}</p>`)
            break
          case 'quote':
            out.push(`<blockquote>${inline(block.v)}</blockquote>`)
            break
          case 'code':
            out.push(`<pre><code>${escapeHtml(block.v)}</code></pre>`)
            break
          case 'list': {
            const tag = block.ordered ? 'ol' : 'ul'
            const items = (block.items ?? []).map((item) => `<li>${inline(item)}</li>`).join('')
            out.push(`<${tag}>${items}</${tag}>`)
            break
          }
          case 'note':
            out.push(`<blockquote><p><strong>${inline(block.title ?? '提示')}</strong></p><p>${inline(block.v)}</p></blockquote>`)
            break
          case 'table': {
            const head = (block.head ?? []).map((h) => `<th>${inline(h)}</th>`).join('')
            const rows = (block.rows ?? []).map((row) => `<tr>${row.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')
            out.push(`<table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`)
            break
          }
          case 'img':
            if (block.src) out.push(`<p><img src="${escapeHtml(block.src)}" alt="${escapeHtml(block.alt ?? '')}" /></p>`)
            break
          default:
            break
        }
      }
    }
  }
  return out.join('\n')
}

export async function addDraft(article, { siteUrl = '' } = {}) {
  const cfg = await wechatConfig()
  if (!cfg.thumbMediaId) {
    throw Object.assign(new Error('请先在「系统设置 → 集成」填写公众号封面素材 thumb_media_id（微信草稿要求必填）'), {
      status: 422,
      code: 'WECHAT_THUMB_REQUIRED',
    })
  }
  const token = await getAccessToken()
  const html = articleToHtml(article)
  if (!html.trim()) throw Object.assign(new Error('文章没有可发布的正文内容'), { status: 422, code: 'WECHAT_EMPTY_CONTENT' })
  const digest = String(article.abstract ?? article.subtitle ?? '').replace(/\s+/g, ' ').slice(0, 120)
  const data = await wechatPost(`/cgi-bin/draft/add?access_token=${encodeURIComponent(token)}`, {
    articles: [
      {
        title: String(article.title ?? '').slice(0, 64),
        author: '晓叶',
        digest,
        content: html,
        content_source_url: siteUrl ? `${String(siteUrl).replace(/\/$/, '')}/learn/${article.id}` : '',
        thumb_media_id: cfg.thumbMediaId,
        need_open_comment: 0,
        only_fans_can_comment: 0,
      },
    ],
  })
  return { ok: true, mediaId: data.media_id ?? null, title: article.title, digest }
}