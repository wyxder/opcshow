/**
 * 内容索引（fx.md A-03）：从持久化的文章数据构建 BM25 索引。
 * 内容写入 / 状态变更后调用 invalidate()，下一次请求重建（增量重建 < 1 分钟）。
 */
import { buildIndex } from './rag.mjs'
import { publicationSnapshot } from '../lib/snapshot.mjs'

let current = null
let inflight = null
let generation = 0

export async function getIndex() {
  if (current) return current
  if (inflight) return inflight
  const token = generation
  inflight = (async () => {
    const data = await publicationSnapshot()
    const built = buildPublicationIndex(data)
    // 构建期间内容又被修改：本次请求可以先拿到结果，但不缓存旧索引。
    if (token === generation) current = built
    return built
  })()
  try {
    return await inflight
  } finally {
    inflight = null
  }
}

export function invalidate() {
  generation += 1
  current = null
}

export async function stats() {
  const idx = await getIndex()
  return { chunks: idx.chunks.length, articles: idx.articles?.length ?? 0, builtAt: idx.builtAt ?? null }
}

export function buildPublicationIndex(data) {
    const published = (data.articles ?? []).filter((a) => !a.status || a.status === 'published')
    const extra = [
      { id: 'catalog', title: '站内文章目录与阅读入口', path: '/learn', sections: [{ id: 'catalog', title: '站内有哪些文章，推荐阅读入口', lead: published.map((a) => a.title).join('；'), subs: [] }] },
      ...(data.projects ?? []).map((p) => ({ id: `project-${p.id}`, title: p.title ?? p.name, path: '/#projects', sections: [{ id: 'projects', title: p.title ?? p.name, lead: [p.desc, p.description, p.summary, p.role, p.award, p.period, ...(p.bullets ?? []), ...(p.stack ?? []), ...(p.tags ?? []), JSON.stringify(p.metrics ?? [])].filter(Boolean).join('；'), subs: [] }] })),
      ...(data.resources ?? []).map((p) => ({ id: `resource-${p.id}`, title: p.name ?? p.title, path: '/work/files', sections: [{ id: 'resource', title: p.name ?? p.title, lead: p.description ?? p.desc ?? '', subs: [] }] })),
      ...(data.profile ? [{ id: 'profile', title: '作者公开简介、联系方式与求职方向', path: '/', sections: [{ id: 'profile', title: '作者是谁、如何联系、求职方向', lead: [data.profile.name, data.profile.role, data.profile.tagline, data.profile.email, data.profile.availability, ...(data.profile.keywords ?? []), ...(Array.isArray(data.profile.bio) ? data.profile.bio : [data.profile.bio])].filter(Boolean).join('；'), subs: [] }] }] : []),
    ]
    return { ...buildIndex([...published, ...extra]), articles: published, version: data.version }
}
