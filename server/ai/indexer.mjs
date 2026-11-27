/**
 * 内容索引（fx.md A-03）：从持久化的文章数据构建 BM25 索引。
 * 内容写入 / 状态变更后调用 invalidate()，下一次请求重建（增量重建 < 1 分钟）。
 */
import { getStores } from '../lib/store.mjs'
import { buildIndex } from './rag.mjs'

let current = null
let inflight = null
let generation = 0

export async function getIndex() {
  if (current) return current
  if (inflight) return inflight
  const token = generation
  inflight = (async () => {
    const { content } = await getStores()
    const data = await content.read()
    const published = (data.articles ?? []).filter((a) => a.status === 'published')
    const built = { ...buildIndex(published), articles: published }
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
