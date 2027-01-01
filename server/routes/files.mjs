/**
 * 文件与对象存储（fx.md B-05）。
 *
 * 本地驱动：文件落在 server/data/uploads，签名直传接口与 S3/OSS 同构，
 * 换云存储只需替换 upload/download 两个函数。
 *
 * POST /api/files/sign               直传签名（admin/editor）
 * PUT  /api/files/upload/:key        上传（签名后）
 * GET  /api/files                    公开文件列表
 * POST /api/files                    手工新建「待上传」元数据记录（无真实文件，不提供下载）
 * PATCH /api/files/:id               编辑文件记录（名称/分类/大小/可见性/状态）
 * POST /api/files/:id/visibility     公开 / 私密
 * POST /api/files/share              分享短链（密码 + 过期）
 * GET  /api/files/download/:token    下载（Range / 密码 / 计数）
 */
import { createReadStream, existsSync } from 'node:fs'
import { mkdir, stat, writeFile, rm } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { route } from '../lib/router.mjs'
import { sendJson, sendError, readJson, readBody, rateLimit, clientIp } from '../lib/http.mjs'
import { env } from '../lib/env.mjs'
import { getStores } from '../lib/store.mjs'
import { getSession, requireRole, audit } from '../lib/auth.mjs'
import { text, integer, oneOf } from '../lib/validate.mjs'
import { getUploadRules } from '../lib/integrations.mjs'

const UPLOAD_DIR = resolve(env.dataDir, 'uploads')

/**
 * BE-05：签名不再只是「返回一个过期时间」，而是真的在服务端登记。
 * 上传时必须能对上（key + 名称 + 体积 + 未过期），否则拒绝。
 */
const signatures = new Map()
let signCount = 0
function sweepSignatures(now) {
  signCount += 1
  if (signCount % 50 !== 0) return
  for (const [key, sig] of signatures) if (sig.expiresAt < now) signatures.delete(key)
}

const humanSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const extOf = (name) => extname(name).replace('.', '').toLowerCase()

const starts = (buf, bytes) => bytes.every((byte, index) => buf[index] === byte)

/** 上传内容与扩展名一致性校验；文本类型额外拦截可执行 HTML/SVG。 */
function assertUploadContent(buf, ext) {
  const bad = (message) => {
    throw Object.assign(new Error(message), { status: 422, code: 'CONTENT_MISMATCH' })
  }
  const textExt = new Set(['md', 'txt', 'csv', 'py', 'html', 'svg'])
  if (textExt.has(ext)) {
    if (buf.includes(0)) bad(`.${ext} 文件包含二进制内容`)
    const raw = buf.toString('utf8')
    if (ext === 'svg' && !/<svg[\s>]/i.test(raw)) bad('SVG 内容与扩展名不匹配')
    if (ext === 'svg' && /<\s*(script|foreignObject|iframe|object|embed|use\s+[^>]*href\s*=\s*["']?https?:)/i.test(raw)) bad('SVG 含可执行或远程引用内容')
    if (ext === 'html' && /<\s*(script|iframe|object|embed)[\s>]/i.test(raw)) bad('HTML 含可执行嵌入内容')
    return
  }
  if (ext === 'pdf' && !buf.subarray(0, 5).equals(Buffer.from('%PDF-'))) bad('PDF 文件头不匹配')
  if (ext === 'png' && !starts(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) bad('PNG 文件头不匹配')
  if ((ext === 'jpg' || ext === 'jpeg') && !starts(buf, [0xff, 0xd8, 0xff])) bad('JPEG 文件头不匹配')
  if (ext === 'webp' && !(buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP')) bad('WebP 文件头不匹配')
  if (ext === 'avif' && buf.toString('ascii', 4, 12) !== 'ftypavif' && buf.toString('ascii', 4, 12) !== 'ftypavis') bad('AVIF 文件头不匹配')
  if (['docx', 'xlsx', 'pptx', 'zip'].includes(ext) && !starts(buf, [0x50, 0x4b, 0x03, 0x04]) && !starts(buf, [0x50, 0x4b, 0x05, 0x06])) bad('.zip / OOXML 文件头不匹配')
  if (ext === 'fig' && !starts(buf, [0x50, 0x4b, 0x03, 0x04]) && buf.toString('ascii', 0, 8) !== 'fig-kiwi') bad('Figma 文件头不匹配')
  // 音频：按容器签名校验，防止把可执行内容改名为 .mp3 绕过白名单
  if (ext === 'mp3' && buf.toString('ascii', 0, 3) !== 'ID3' && !(buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) bad('MP3 文件头不匹配')
  if (ext === 'wav' && !(buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE')) bad('WAV 文件头不匹配')
  if (ext === 'm4a' && buf.toString('ascii', 4, 8) !== 'ftyp') bad('M4A 文件头不匹配')
  if (ext === 'ogg' && buf.toString('ascii', 0, 4) !== 'OggS') bad('OGG 文件头不匹配')
  if (ext === 'flac' && buf.toString('ascii', 0, 4) !== 'fLaC') bad('FLAC 文件头不匹配')
}

const AUDIO_EXT = new Set(['mp3', 'wav', 'm4a', 'ogg', 'flac'])
const AUDIO_MIME = { mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', flac: 'audio/flac' }

/** 手工新建 / 编辑记录共用的状态白名单：pending = 只有元数据、还没上传真实文件 */
const FILE_STATUS = ['published', 'pending', 'trashed']

const hashPassword = (pwd) => {
  const salt = randomBytes(12).toString('hex')
  return `${salt}:${scryptSync(pwd, salt, 32).toString('hex')}`
}
const checkPassword = (pwd, stored) => {
  if (!stored) return true
  const [salt, hash] = stored.split(':')
  return timingSafeEqual(scryptSync(pwd ?? '', salt, 32), Buffer.from(hash, 'hex'))
}

route('POST', '/api/files/sign', async ({ req, res, reqId }) => {
  const session = requireRole(await getSession(req))
  const body = await readJson(req, 64 * 1024)
  const rules = await getUploadRules()
  const name = text(body.name, { field: '文件名', min: 1, max: 200 })
  const size = integer(body.size, { field: '文件大小', min: 1, max: rules.maxBytes })
  const ext = extOf(name)
  if (!rules.allowedExt.includes(ext)) return sendError(res, 422, 'MIME_NOT_ALLOWED', `不允许的类型 .${ext}`, reqId)
  const key = `${Date.now().toString(36)}-${randomBytes(6).toString('hex')}.${ext}`
  const ttl = 10 * 60 * 1000
  const expiresAt = Date.now() + ttl
  sweepSignatures(Date.now())
  signatures.set(key, { expiresAt, name, size, ext, user: session.user })
  await audit(session.user, 'files.sign', key, null, { name, size })
  sendJson(res, 200, {
    driver: env.upload.driver,
    key,
    uploadUrl: `/api/files/upload/${key}`,
    method: 'PUT',
    expiresAt: new Date(expiresAt).toISOString(),
    maxBytes: rules.maxBytes,
    headers: { 'Content-Type': 'application/octet-stream' },
    meta: { name, size, ext },
  })
})

route('PUT', '/api/files/upload/:key', async ({ req, res, reqId, params, url }) => {
  const session = requireRole(await getSession(req))
  if (!params.key || !/^[a-z0-9-]+\.[a-z0-9]+$/i.test(params.key)) return sendError(res, 422, 'BAD_KEY', '上传 key 不合法', reqId)
  const sig = signatures.get(params.key)
  if (!sig) return sendError(res, 410, 'SIGNATURE_REQUIRED', '请先申请上传签名', reqId)
  if (sig.expiresAt < Date.now()) {
    signatures.delete(params.key)
    return sendError(res, 410, 'SIGNATURE_EXPIRED', '上传签名已过期，请重新申请', reqId)
  }
  if (sig.user && sig.user !== session.user) return sendError(res, 403, 'SIGNATURE_OWNER_MISMATCH', '上传签名不属于当前账号', reqId)
  const rules = await getUploadRules()
  const buf = await readBody(req, Math.max(rules.maxBytes, sig.size ?? 0))
  if (!buf.length) return sendError(res, 422, 'EMPTY_FILE', '文件为空', reqId)
  if (sig.size && buf.length > sig.size) return sendError(res, 422, 'SIZE_MISMATCH', '文件大小超过签名声明', reqId)
  try {
    assertUploadContent(buf, sig.ext)
  } catch (err) {
    return sendError(res, err.status ?? 422, err.code ?? 'CONTENT_MISMATCH', err.message, reqId)
  }
  await mkdir(UPLOAD_DIR, { recursive: true })
  const name = text(url.searchParams.get('name') ?? sig.name ?? params.key, { field: '文件名', max: 200 })
  const category = text(url.searchParams.get('category') ?? '未分类', { field: '分类', max: 40 })
  signatures.delete(params.key)
  await writeFile(join(UPLOAD_DIR, params.key), buf)
  const { files } = await getStores()
  const item = await files.update((data) => {
    const existing = data.files.find((f) => f.storageKey === params.key)
    if (existing) {
      existing.sizeBytes = buf.length
      existing.size = humanSize(buf.length)
      return existing
    }
    const record = {
      id: `file_${Date.now()}_${randomBytes(3).toString('hex')}`,
      name,
      ext: extOf(name),
      size: humanSize(buf.length),
      sizeBytes: buf.length,
      category,
      storageKey: params.key,
      visibility: 'private',
      status: 'published',
      downloads: 0,
      date: new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
    }
    data.files.unshift(record)
    return record
  })
  await audit(session.user, 'files.upload', params.key, null, { id: item.id, size: buf.length })
  sendJson(res, 201, { id: item.id, key: params.key, size: item.size, url: `/api/files/download-by-id/${item.id}` })
})

route('GET', '/api/files', async ({ req, res, url }) => {
  const { files } = await getStores()
  const data = await files.read()
  const session = await getSession(req)
  // BE-05：后台要能看到 private / 回收站；公开只返回 published + public
  const adminScope = Boolean(session) && url.searchParams.get('scope') === 'admin'
  const list = data.files
    .filter((f) => (adminScope ? f.status !== 'deleted' : f.status === 'published' && f.visibility === 'public'))
    // 回收站条目与「待上传」记录没有存储实体，不给下载地址，前台如实显示禁用态
    .map((f) => (f.status === 'trashed' || !f.storageKey ? { ...f } : { ...f, url: `/api/files/download-by-id/${f.id}` }))
  sendJson(res, 200, list)
})

route('POST', '/api/files', async ({ req, res, reqId }) => {
  const session = requireRole(await getSession(req))
  const body = await readJson(req, 32 * 1024)
  const name = text(body.name, { field: '文件名', min: 1, max: 200 })
  const category = text(body.category ?? '未分类', { field: '分类', max: 40 })
  const size = body.size ? text(body.size, { field: '大小', max: 20 }) : '—'
  const { files } = await getStores()
  const record = await files.update((data) => {
    const item = {
      id: `file_${Date.now()}_${randomBytes(3).toString('hex')}`,
      name,
      ext: extOf(name),
      size,
      sizeBytes: 0,
      category,
      // 没有 storageKey = 还没上传真实文件；状态固定 pending，下载入口天然不可用
      visibility: 'private',
      status: 'pending',
      downloads: 0,
      date: new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
    }
    data.files.unshift(item)
    return item
  })
  await audit(session.user, 'files.create', record.id, null, { name, category })
  sendJson(res, 201, record)
})

route('PATCH', '/api/files/:id', async ({ req, res, reqId, params }) => {
  const session = requireRole(await getSession(req))
  const body = await readJson(req, 32 * 1024)
  const { files } = await getStores()
  const item = await files.update((data) => {
    const f = data.files.find((x) => x.id === params.id)
    if (!f) throw Object.assign(new Error('文件不存在'), { status: 404, code: 'NOT_FOUND' })
    if (body.name !== undefined) {
      f.name = text(body.name, { field: '文件名', min: 1, max: 200 })
      f.ext = extOf(f.name)
    }
    if (body.category !== undefined) f.category = text(body.category, { field: '分类', min: 1, max: 40 })
    if (body.size !== undefined) f.size = text(body.size, { field: '大小', min: 1, max: 20 })
    if (body.visibility !== undefined) f.visibility = oneOf(body.visibility, ['public', 'private'], 'visibility')
    if (body.status !== undefined) {
      f.status = oneOf(body.status, FILE_STATUS, 'status')
      if (f.status === 'trashed') { f.deletedAt = new Date().toISOString(); data.shares = data.shares.filter((s) => s.fileId !== f.id) }
      else delete f.deletedAt
    }
    return f
  })
  await audit(session.user, 'files.update', params.id, null, { fields: Object.keys(body) })
  sendJson(res, 200, item)
})

route('POST', '/api/files/:id/visibility', async ({ req, res, reqId, params }) => {
  const session = requireRole(await getSession(req))
  const body = await readJson(req, 32 * 1024)
  const visibility = oneOf(body.visibility, ['public', 'private'], 'visibility')
  const { files } = await getStores()
  const item = await files.update((data) => {
    const f = data.files.find((x) => x.id === params.id)
    if (!f) throw Object.assign(new Error('文件不存在'), { status: 404, code: 'NOT_FOUND' })
    f.visibility = visibility
    return f
  })
  await audit(session.user, 'files.visibility', params.id, null, { visibility })
  sendJson(res, 200, { id: item.id, visibility: item.visibility })
})

route('DELETE', '/api/files/:id', async ({ req, res, reqId, params, url }) => {
  const session = requireRole(await getSession(req))
  const { files } = await getStores()
  const permanent = url.searchParams.get('permanent') === '1'
  if (permanent) {
    const data = await files.read()
    const target = data.files.find((f) => f.id === params.id)
    if (!target) return sendError(res, 404, 'NOT_FOUND', '文件不存在', reqId)
    if (target.storageKey) await rm(join(UPLOAD_DIR, target.storageKey), { force: true })
    await files.update((d) => {
      d.files = d.files.filter((f) => f.id !== params.id)
      d.shares = d.shares.filter((s) => s.fileId !== params.id)
    })
    await audit(session.user, 'files.purge', params.id, null, null)
    return sendJson(res, 200, { id: params.id, purged: true })
  }
  const item = await files.update((data) => {
    const f = data.files.find((x) => x.id === params.id)
    if (!f) throw Object.assign(new Error('文件不存在'), { status: 404, code: 'NOT_FOUND' })
    f.status = 'trashed'
    data.shares = data.shares.filter((s) => s.fileId !== f.id)
    f.deletedAt = new Date().toISOString()
    return f
  })
  await audit(session.user, 'files.trash', params.id, null, null)
  sendJson(res, 200, { id: item.id, status: item.status })
})

route('POST', '/api/files/:id/restore', async ({ req, res, reqId, params }) => {
  const session = requireRole(await getSession(req))
  const { files } = await getStores()
  const item = await files.update((data) => {
    const f = data.files.find((x) => x.id === params.id)
    if (!f) throw Object.assign(new Error('文件不存在'), { status: 404, code: 'NOT_FOUND' })
    f.status = 'published'
    delete f.deletedAt
    return f
  })
  await audit(session.user, 'files.restore', params.id, null, null)
  sendJson(res, 200, { id: item.id, status: item.status })
})

route('POST', '/api/files/share', async ({ req, res, reqId }) => {
  const session = requireRole(await getSession(req))
  const body = await readJson(req, 64 * 1024)
  const fileId = text(body.fileId, { field: 'fileId', min: 1, max: 80 })
  const password = body.password ? text(body.password, { field: '密码', min: 4, max: 32 }) : ''
  const expiresDays = integer(body.expiresDays ?? 0, { field: '有效期', min: 0, max: 3650 })
  const { files } = await getStores()
  const result = await files.update((data) => {
    const file = data.files.find((f) => f.id === fileId)
    if (!file || ['trashed', 'deleted'].includes(file.status)) throw Object.assign(new Error('文件不存在'), { status: 404, code: 'NOT_FOUND' })
    const token = randomBytes(9).toString('base64url')
    const share = {
      id: `share_${Date.now()}`,
      fileId,
      name: file.name,
      token,
      passwordHash: password ? hashPassword(password) : null,
      expiresAt: expiresDays ? new Date(Date.now() + expiresDays * 86400000).toISOString() : null,
      visits: 0,
      createdAt: new Date().toISOString(),
    }
    data.shares.unshift(share)
    return share
  })
  await audit(session.user, 'files.share', fileId, null, { token: result.token })
  sendJson(res, 201, {
    id: result.id,
    token: result.token,
    url: `/api/files/download/${result.token}`,
    hasPassword: Boolean(result.passwordHash),
    expiresAt: result.expiresAt,
  })
})

route('GET', '/api/files/shares', async ({ req, res }) => {
  const session = await getSession(req)
  if (!session) return sendJson(res, 200, [])
  const { files } = await getStores()
  const data = await files.read()
  // 只暴露「是否设置密码」，哈希永远不出服务端
  sendJson(res, 200, data.shares.map(({ passwordHash, ...s }) => ({ ...s, hasPassword: Boolean(passwordHash) })))
})

route('DELETE', '/api/files/share/:token', async ({ req, res, params }) => {
  const session = requireRole(await getSession(req))
  const { files } = await getStores()
  await files.update((data) => {
    data.shares = data.shares.filter((s) => s.token !== params.token)
  })
  await audit(session.user, 'files.share.delete', params.token, null, null)
  sendJson(res, 200, { ok: true })
})

function countDownload(req, res, files, fileId, token) {
  if (req.method === 'HEAD') return
  res.once('finish', () => {
    if (res.statusCode !== 200) return // Range probes and partial segments are not whole downloads.
    void files.update((data) => {
      const file = data.files.find((f) => f.id === fileId)
      if (file) file.downloads = (file.downloads ?? 0) + 1
      const share = data.shares.find((s) => s.token === token)
      if (share) share.visits = (share.visits ?? 0) + 1
    }).catch(() => {})
  })
}

const grants = new Map()
route('POST', '/api/files/share/:token/grant', async ({ req, res, reqId, params }) => {
  if (!rateLimit(`share-pw:${clientIp(req)}`, 5, 10 * 60 * 1000).ok) return sendError(res, 429, 'RATE_LIMITED', '尝试次数过多', reqId)
  const body = await readJson(req, 4096)
  const data = await (await getStores()).files.read()
  const share = data.shares.find((s) => s.token === params.token)
  const file = data.files.find((f) => f.id === share?.fileId)
  if (!share || !file || file.status !== 'published' || (share.expiresAt && Date.parse(share.expiresAt) < Date.now())) return sendError(res, 404, 'NOT_FOUND', '链接已失效', reqId)
  if (share.passwordHash && !checkPassword(body.password, share.passwordHash)) return sendError(res, 401, 'PASSWORD_REQUIRED', '访问密码不正确', reqId)
  for (const [key, value] of grants) if (value.expires < Date.now()) grants.delete(key)
  const grant = randomBytes(32).toString('base64url')
  grants.set(grant, { token: share.token, expires: Date.now() + 300000 })
  res.setHeader('Set-Cookie', `file_grant=${grant}; HttpOnly; SameSite=Strict; Path=/api/files/download/; Max-Age=300${env.cookieSecure ? '; Secure' : ''}`)
  sendJson(res, 200, { url: `/api/files/download/${share.token}`, expiresIn: 300 })
})

function streamFile(req, res, key, name) {
  const full = join(UPLOAD_DIR, key)
  if (!existsSync(full)) return sendError(res, 404, 'FILE_MISSING', '文件不存在或已清理', 'req_file')
  const mime = {
    pdf: 'application/pdf',
    md: 'text/markdown; charset=utf-8',
    txt: 'text/plain; charset=utf-8',
    csv: 'text/csv; charset=utf-8',
    html: 'text/html; charset=utf-8',
    json: 'application/json',
    py: 'text/x-python; charset=utf-8',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    avif: 'image/avif',
    svg: 'image/svg+xml',
    zip: 'application/zip',
    rar: 'application/vnd.rar',
    exe: 'application/vnd.microsoft.portable-executable',
    ...AUDIO_MIME,
  }[extOf(key)] ?? 'application/octet-stream'
  // 图片 / 音频要被 <img> / <audio> 直接引用：附件头改为 inline；SVG 与其余类型保持下载语义
  const inline = (/^image\//.test(mime) && mime !== 'image/svg+xml') || AUDIO_EXT.has(extOf(key))

  stat(full).then((s) => {
    const range = req.headers.range
    const headersBase = {
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(name ?? key)}"`,
      'Cache-Control': 'no-store',
    }
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range)
      const start = m?.[1] ? Number(m[1]) : Math.max(0, s.size - Number(m?.[2]))
      const end = m?.[1] && m[2] ? Math.min(Number(m[2]), s.size - 1) : s.size - 1
      if (!m || (!m[1] && !m[2]) || !Number.isSafeInteger(start) || start > end || start >= s.size) {
        res.writeHead(416, { ...headersBase, 'Content-Range': `bytes */${s.size}` })
        return res.end()
      }
      res.writeHead(206, { ...headersBase, 'Content-Range': `bytes ${start}-${end}/${s.size}`, 'Content-Length': end - start + 1 })
      if (req.method === 'HEAD') return res.end()
      const stream = createReadStream(full, { start, end })
      stream.on('error', () => res.destroy())
      res.on('close', () => stream.destroy())
      stream.pipe(res)
      return
    }
    res.writeHead(200, { ...headersBase, 'Content-Length': s.size })
    if (req.method === 'HEAD') return res.end()
    const stream = createReadStream(full)
    stream.on('error', () => res.destroy())
    res.on('close', () => stream.destroy())
    stream.pipe(res)
  }).catch(() => {
    // stat 在 existsSync 之后失败（文件被并发删除）时必须结束响应，否则连接永久挂起
    if (!res.headersSent) sendError(res, 500, 'FILE_STAT_FAILED', '读取文件信息失败', 'req_file')
    else res.end()
  })
}

route('GET', '/api/files/download-by-id/:id', async ({ req, res, reqId, params }) => {
  const { files } = await getStores()
  const data = await files.read()
  const file = data.files.find((f) => f.id === params.id)
  if (!file || file.status === 'deleted' || file.status === 'trashed') return sendError(res, 404, 'NOT_FOUND', '文件不存在', reqId)
  // 手工新建的「待上传」记录没有存储实体，如实拒绝而不是读盘报错
  if (!file.storageKey) return sendError(res, 404, 'FILE_MISSING', '文件尚未上传实际内容，暂不可下载', reqId)
  if (file.visibility !== 'public') {
    const session = await getSession(req)
    if (!session) return sendError(res, 404, 'NOT_FOUND', '文件不存在', reqId)
  }
  countDownload(req, res, files, file.id)
  streamFile(req, res, file.storageKey, file.name)
})

route('GET', '/api/files/download/:token', async ({ req, res, reqId, params, url }) => {
  if (!rateLimit(`dl:${clientIp(req)}`, 30, 60 * 1000).ok) return sendError(res, 429, 'RATE_LIMITED', '下载过于频繁', reqId)
  const { files } = await getStores()
  const data = await files.read()
  const share = data.shares.find((s) => s.token === params.token)
  // 过期或不存在的链接返回同一个 404，不暴露文件是否存在
  if (!share || (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now())) return sendError(res, 404, 'NOT_FOUND', '链接不存在或已失效', reqId)
  const grantId = /(?:^|;\s*)file_grant=([^;]+)/.exec(req.headers.cookie ?? '')?.[1]
  const grant = grants.get(grantId)
  if (share.passwordHash && !(grant?.token === share.token && grant.expires > Date.now())) {
    // BE-05：密码错误单独限流，避免 30/分 的下载限流被用来爆破
    if (!rateLimit(`share-pw:${clientIp(req)}`, 5, 10 * 60 * 1000).ok) return sendError(res, 429, 'RATE_LIMITED', '密码错误次数过多，请稍后再试', reqId)
    if (req.headers.accept?.includes('text/html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'" })
      return res.end('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>文件访问验证</title><h1>输入分享密码</h1><form id="grant"><label>密码 <input name="password" type="password" required maxlength="32"></label><button>验证并下载</button></form><p role="status" id="status"></p><script src="/file-share.js" defer></script></html>')
    }
    return sendError(res, 401, 'PASSWORD_REQUIRED', '请通过 POST /api/files/share/:token/grant 验证密码', reqId)
  }
  const file = data.files.find((f) => f.id === share.fileId)
  if (!file || ['deleted', 'trashed'].includes(file.status)) return sendError(res, 404, 'NOT_FOUND', '链接不存在或已失效', reqId)
  if (!file.storageKey) return sendError(res, 404, 'FILE_MISSING', '文件尚未上传实际内容，暂不可下载', reqId)
  countDownload(req, res, files, file.id, share.token)
  streamFile(req, res, file.storageKey, file.name)
})
