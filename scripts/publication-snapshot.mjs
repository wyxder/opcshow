import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
export function readPublication(root) {
  const file = process.env.PUBLICATION_SNAPSHOT ? resolve(process.env.PUBLICATION_SNAPSHOT) : join(root, 'server/data/content.json')
  if (!existsSync(file)) return null
  const data = JSON.parse(readFileSync(file, 'utf8'))
  if (!Array.isArray(data.articles)) throw new Error('发布快照缺少 articles 数组')
  if (!process.env.PUBLICATION_SNAPSHOT) {
    const file = join(root, 'server/data/settings.json')
    if (existsSync(file)) { const saved = JSON.parse(readFileSync(file, 'utf8')); data.profile = saved.profile ?? data.profile; data.siteMeta = saved.site ?? data.siteMeta }
  }
  data.version ??= createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 24)
  return data
}
