const fail = (field, message) => { throw Object.assign(new Error(`${field}: ${message}`), { status: 422, code: 'INVALID_CONTENT', details: { field } }) }
const string = (v, field) => { if (typeof v !== 'string' || !v.trim()) fail(field, '不能为空') }
const list = (v, field) => { if (!Array.isArray(v)) fail(field, '必须是数组') }
const object = (v, field) => { if (!v || typeof v !== 'object' || Array.isArray(v)) fail(field, '必须是对象') }
export const safeLinks = (value, path = 'payload') => {
  if (!value || typeof value !== 'object') return
  for (const [key, v] of Object.entries(value)) {
    if (typeof v === 'string' && /^(url|src|href|cover|github|avatar)$/i.test(key) && v && !/^(https?:\/\/|\/(?!\/)|#)/i.test(v)) fail(`${path}.${key}`, '只允许 http(s) 或站内地址')
    if (v && typeof v === 'object') safeLinks(v, `${path}.${key}`)
  }
}
/** Validate complete merged records, including updates to already published content. */
export function validateContent(domain, item, publishing = item.status === 'published') {
  safeLinks(item)
  if (!publishing) return item
  if (domain === 'articles') {
    string(item.title, 'title'); string(item.category, 'category'); list(item.sections, 'sections'); list(item.tags, 'tags')
    for (const [i, section] of item.sections.entries()) {
      object(section, `sections.${i}`)
      string(section.id, `sections.${i}.id`); string(section.title, `sections.${i}.title`); list(section.subs, `sections.${i}.subs`)
      for (const [j, sub] of section.subs.entries()) {
        const field = `sections.${i}.subs.${j}`
        object(sub, field); string(sub.id, `${field}.id`); list(sub.blocks, `${field}.blocks`)
        for (const [k, block] of sub.blocks.entries()) { object(block, `${field}.blocks.${k}`); string(block.t, `${field}.blocks.${k}.t`) }
      }
    }
  } else if (domain === 'tracks') {
    string(item.title, 'title'); list(item.lyric, 'lyric'); list(item.bars, 'bars')
    if (!Number.isFinite(item.duration) || item.duration <= 0) fail('duration', '必须是正数')
  } else if (domain === 'moments') { string(item.text ?? item.content, 'text'); list(item.media, 'media') }
  else if (domain === 'projects') { string(item.title ?? item.name, 'title'); list(item.tags, 'tags') }
  else if (domain === 'friends') { string(item.name, 'name'); string(item.url, 'url') }
  else if (domain === 'danmaku') string(item.text ?? item.content, 'text')
  else if (domain === 'skills') { string(item.key, 'key'); list(item.keywords, 'keywords') }
  else if (domain === 'resources') string(item.name ?? item.title, 'name')
  else if (domain === 'trips') string(item.city ?? item.name, 'city')
  else if (domain === 'awards') string(item.title ?? item.name, 'title')
  else if (domain === 'love') { string(item.title, 'title'); string(item.date, 'date') }
  else if (domain === 'media') { string(item.name, 'name'); string(item.handle, 'handle') }
  return item
}

export function requireVersion(req, item) {
  const value = req.headers['if-match']?.replaceAll('"', '')
  if (value === undefined) throw Object.assign(new Error('请携带内容版本后重试'), { status: 428, code: 'VERSION_REQUIRED' })
  if (Number(value) !== (item?.version ?? 0)) throw Object.assign(new Error('内容已更新，请重新载入'), { status: 409, code: 'VERSION_CONFLICT', details: { currentVersion: item?.version ?? 0 } })
}
