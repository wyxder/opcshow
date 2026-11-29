import { getStores } from './store.mjs'
import { sha256 } from './http.mjs'
export async function publicationSnapshot() {
  const { content, settings } = await getStores()
  const [data, saved] = await Promise.all([content.read(), settings.read()])
  const out = { ...data, profile: saved.profile ?? data.profile, siteMeta: saved.site ?? data.siteMeta }
  for (const [key, rows] of Object.entries(out)) if (Array.isArray(rows) && rows.some((r) => r?.status)) out[key] = rows.filter((r) => r.status === 'published')
  return { schemaVersion: 1, version: sha256(JSON.stringify(out)).slice(0, 24), ...out }
}
