import { apiJson } from './http'

export type Page<T> = { items: T[]; total: number; nextCursor: string | null }
export const contentVersions = new Map<string, number>()

/** Cursor traversal for consumers that need a complete catalog. No silent truncation. */
export async function allPages<T>(path: string): Promise<T[]> {
  const items: T[] = []
  const seen = new Set<string>()
  let cursor: string | null = null
  do {
    const query = new URLSearchParams({ page: '1', limit: '100' })
    if (cursor) query.set('cursor', cursor)
    const page: Page<T> = await apiJson<Page<T>>(`${path}${path.includes('?') ? '&' : '?'}${query}`, { cache: 'no-store' })
    items.push(...page.items)
    const domain = path.split('?')[0].split('/').pop()
    for (const row of page.items as { id?: string; version?: number }[]) if (row.id && typeof row.version === 'number') contentVersions.set(`${domain}/${row.id}`, row.version)
    cursor = page.nextCursor
    if (cursor && seen.has(cursor)) throw new Error('分页游标重复，请刷新重试')
    if (cursor) seen.add(cursor)
  } while (cursor)
  return items
}
