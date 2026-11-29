import { randomBytes } from 'node:crypto'
import { route } from '../lib/router.mjs'
import { readJson, sendJson, sendError, sha256, rateLimit, ipHash } from '../lib/http.mjs'
import { getStores } from '../lib/store.mjs'
const safeUrl = (v) => typeof v === 'string' && /^(https:\/\/|\/(?!\/))/.test(v) ? v.slice(0, 500) : ''
const avatar = (v) => !v || v.isCloned || v.originalUrl ? null : { id: String(v.id ?? '').slice(0, 160), name: String(v.name ?? '').slice(0, 80), type: ['live2d', '3d', 'image'].includes(v.type) ? v.type : 'image', url: safeUrl(v.url), modelPath: safeUrl(v.modelPath), isCloned: false }
route('POST', '/api/ai/shares', async ({ req, res, reqId }) => {
  if (!rateLimit(`share:${ipHash(req)}`, 10, 3600000).ok) return sendError(res, 429, 'RATE_LIMITED', '分享创建过于频繁', reqId)
  const body = await readJson(req, 16000)
  const config = { version: 3, profile: { name: String(body.profile?.name ?? '').slice(0, 40), bio: String(body.profile?.bio ?? '').slice(0, 240), avatar: safeUrl(body.profile?.avatar) }, customAvatar: avatar(body.customAvatar), avatarModel: avatar(body.avatarModel), voiceModel: null, characterStyle: body.characterStyle === 'realistic' ? 'realistic' : 'cartoon', background: safeUrl(body.background) || 'library' }
  const id = randomBytes(16).toString('base64url'), revokeToken = randomBytes(24).toString('base64url')
  const expiresAt = Date.now() + 7 * 86400000
  await (await getStores()).ai.update((d) => { d.shares = (d.shares ?? []).filter((s) => s.expiresAt > Date.now()).slice(-499); d.shares.push({ id, config, expiresAt, revokeHash: sha256(revokeToken) }) })
  sendJson(res, 201, { id, revokeToken, expiresAt })
})
route('GET', '/api/ai/shares/:id', async ({ res, reqId, params }) => {
  const row = ((await (await getStores()).ai.read()).shares ?? []).find((s) => s.id === params.id && s.expiresAt > Date.now())
  if (!row) return sendError(res, 404, 'SHARE_NOT_FOUND', '分享不存在、已撤销或已过期', reqId)
  sendJson(res, 200, { config: row.config, expiresAt: row.expiresAt })
})
route('DELETE', '/api/ai/shares/:id', async ({ req, res, reqId, params }) => {
  const token = String(req.headers['x-session-token'] ?? '')
  const ai = (await getStores()).ai
  await ai.update((d) => {
    const row = (d.shares ?? []).find((s) => s.id === params.id)
    if (!row) return
    if (sha256(token) !== row.revokeHash) throw Object.assign(new Error('无权撤销该分享'), { status: 403, code: 'FORBIDDEN' })
    d.shares = d.shares.filter((s) => s.id !== params.id)
  })
  sendJson(res, 200, { ok: true })
})
