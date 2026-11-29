/**
 * 启动期内容水合（单一真源桥接，迁移期）。
 *
 * 前台页面仍直接 import `src/data/*`；这里在 React 挂载前拉一次已发布内容并原地替换数组，
 * 让「后台改 → 前台生效」。数据模块用动态 import，避免把文章正文等大对象压进入口包。
 * 失败 / 超时 / 未接服务端 → 保留本地快照。
 */
import { serverConfig } from './config'
import { apiJsonSafe } from './http'
import { allPages } from './pagination'
import { updateContentState } from './content-state'
import { configureAnalytics } from './analytics'

const replace = <T,>(target: T[], items: T[]) => {
  if (!Array.isArray(items)) return false
  target.splice(0, target.length, ...items)
  return true
}

async function get<T>(path: string): Promise<T | null> {
  if (path.startsWith('/api/content/')) return allPages(path).catch(() => null) as Promise<T | null>
  return apiJsonSafe<T>(path, { timeoutMs: 3500 })
}

let generation = 0
export async function hydrateSiteData(path = window.location.pathname): Promise<void> {
  const current = ++generation
  if (path.startsWith('/admin')) return
  const domains = path === '/' ? ['articles', 'projects', 'moments', 'trips', 'awards', 'skills'] : path.startsWith('/learn') ? ['articles'] : path.includes('moments') ? ['moments'] : path.includes('travel') ? ['trips'] : path.includes('music') ? ['tracks'] : path.includes('friends') ? ['friends'] : path.includes('files') ? ['resources'] : []
  const scopedGet = <T,>(url: string): Promise<T | null> => domains.includes(url.split('/').pop()!.split('?')[0]) || url === '/api/profile' ? get<T>(url) : Promise.resolve(null)
  if (!serverConfig.enabled) return
  updateContentState({ loading: true, error: '' })
  const settings = await apiJsonSafe<{ site: { analytics?: boolean; structuredData?: boolean; robots?: string; title?: string; description?: string; url?: string } }>('/api/settings')
  if (current !== generation) return
  configureAnalytics(settings?.site?.analytics !== false)

  const [dataIndex, dataLife, dataMe, dataProjects, dataSite, dataWork] = await Promise.all([
    import('@/data/articles.index'),
    import('@/data/life'),
    import('@/data/me'),
    import('@/data/projects'),
    import('@/data/site'),
    import('@/data/work'),
  ])
  if (settings?.site) Object.assign(dataSite.siteMeta, settings.site)

  const [articlesData, projectsData, momentsData, tripsData, tracksData, friendsData, awardsData, skillsData, danmakuData, resourcesData, profileData] = await Promise.all([
    scopedGet<typeof dataIndex.articleMeta>('/api/content/articles?summary=1'),
    scopedGet<typeof dataProjects.projects>('/api/content/projects'),
    scopedGet<typeof dataLife.moments>('/api/content/moments'),
    scopedGet<typeof dataLife.trips>('/api/content/trips'),
    scopedGet<typeof dataLife.playlist>('/api/content/tracks'),
    scopedGet<typeof dataMe.friends>('/api/content/friends'),
    scopedGet<typeof dataSite.awards>('/api/content/awards'),
    scopedGet<typeof dataSite.skillGroups>('/api/content/skills'),
    scopedGet<typeof dataMe.danmakuSeeds>('/api/content/danmaku'),
    scopedGet<typeof dataWork.resourceFiles>('/api/content/resources'),
    scopedGet<Partial<typeof dataSite.profile>>('/api/profile'),
  ])
  if (current !== generation) return

  if (articlesData) {
    replace(dataIndex.articleMeta, articlesData)
  }
  if (projectsData) {
    // 服务端快照只覆盖可编辑字段；封面 / GitHub 属于静态展示配置，
    // 服务端未保存时沿用本地快照，避免水合后卡片丢失封面与入口。
    const localById = new Map(dataProjects.projects.map((p) => [p.id, p]))
    const merged = projectsData.map((p) => {
      const local = localById.get(p.id)
      return local ? { ...local, ...p, cover: p.cover || local.cover, github: p.github || local.github } : p
    })
    replace(dataProjects.projects, merged)
  }
  if (momentsData) replace(dataLife.moments, momentsData)
  if (tripsData) replace(dataLife.trips, tripsData)
  if (tracksData) replace(dataLife.playlist, tracksData)
  if (friendsData) replace(dataMe.friends, friendsData)
  if (awardsData) replace(dataSite.awards, awardsData)
  if (skillsData) {
    // 服务端旧快照可能缺新增字段（如 keywords）：按 key 用本地快照补齐，避免前台整页报错
    const merged = skillsData.map((s) => {
      const local = dataSite.skillGroups.find((g) => g.key === (s as { key?: string }).key)
      return local ? { ...local, ...s, keywords: s.keywords?.length ? s.keywords : local.keywords } : s
    })
    replace(dataSite.skillGroups, merged)
  }
  if (danmakuData) replace(dataMe.danmakuSeeds, danmakuData)
  if (resourcesData) replace(dataWork.resourceFiles, resourcesData)

  // 后台「个人中心 → 资料」保存后要真的反映到前台：前台页面直接 import data/site.ts 的 profile，
  // 这里按白名单把服务端字段原地覆盖，避免把多余字段写进静态数据对象。
  if (profileData && typeof profileData === 'object') {
    const target = dataSite.profile as unknown as Record<string, unknown>
    for (const key of ['name', 'latin', 'handle', 'role', 'tagline', 'location', 'hometown', 'age', 'status', 'availability', 'email', 'wechat', 'phone', 'bio', 'keywords', 'avatar', 'socials']) {
      if (profileData[key as keyof typeof profileData] !== undefined) target[key] = profileData[key as keyof typeof profileData]
    }
  }
  const results: Record<string, unknown> = { articles: articlesData, projects: projectsData, moments: momentsData, trips: tripsData, tracks: tracksData, friends: friendsData, awards: awardsData, skills: skillsData, danmaku: danmakuData, resources: resourcesData }
  const stale = domains.some((domain) => results[domain] === null)
  updateContentState({ loading: false, stale, error: stale ? '部分内容同步失败，当前显示上次快照' : '', updatedAt: new Date().toISOString() })
}
