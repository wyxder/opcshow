/**
 * 启动期内容水合（单一真源桥接，迁移期）。
 *
 * 前台页面仍直接 import `src/data/*`；这里在 React 挂载前拉一次已发布内容并原地替换数组，
 * 让「后台改 → 前台生效」。数据模块用动态 import，避免把文章正文等大对象压进入口包。
 * 失败 / 超时 / 未接服务端 → 保留本地快照。
 */
import { serverConfig } from './config'
import { apiJsonSafe } from './http'

const replace = <T,>(target: T[], items: T[]) => {
  if (!Array.isArray(items)) return false
  target.splice(0, target.length, ...items)
  return true
}

async function get<T>(path: string): Promise<T | null> {
  return apiJsonSafe<T>(path, { timeoutMs: 3500 })
}

export async function hydrateSiteData(): Promise<void> {
  if (!serverConfig.enabled) return

  const [dataArticles, dataIndex, dataLife, dataMe, dataProjects, dataSite, dataWork] = await Promise.all([
    import('@/data/articles'),
    import('@/data/articles.index'),
    import('@/data/life'),
    import('@/data/me'),
    import('@/data/projects'),
    import('@/data/site'),
    import('@/data/work'),
  ])

  const [articlesData, projectsData, momentsData, tripsData, tracksData, friendsData, awardsData, skillsData, danmakuData, resourcesData, profileData] = await Promise.all([
    get<typeof dataArticles.articles>('/api/content/articles'),
    get<typeof dataProjects.projects>('/api/content/projects'),
    get<typeof dataLife.moments>('/api/content/moments'),
    get<typeof dataLife.trips>('/api/content/trips'),
    get<typeof dataLife.playlist>('/api/content/tracks'),
    get<typeof dataMe.friends>('/api/content/friends'),
    get<typeof dataSite.awards>('/api/content/awards'),
    get<typeof dataSite.skillGroups>('/api/content/skills'),
    get<typeof dataMe.danmakuSeeds>('/api/content/danmaku'),
    get<typeof dataWork.resourceFiles>('/api/content/resources'),
    get<Partial<typeof dataSite.profile>>('/api/profile'),
  ])

  if (articlesData?.length) {
    replace(dataArticles.articles, articlesData)
    replace(
      dataIndex.articleMeta,
      articlesData.map((a) => ({
        id: a.id,
        title: a.title,
        subtitle: (a as { subtitle?: string }).subtitle ?? '',
        category: a.category,
        date: a.date,
        readMin: a.readMin,
        views: a.views ?? 0,
        abstract: (a as { abstract?: string }).abstract ?? '',
        tags: (a as { tags?: string[] }).tags ?? [],
      })) as unknown as typeof dataIndex.articleMeta,
    )
  }
  if (projectsData?.length) {
    // 服务端快照只覆盖可编辑字段；封面 / GitHub 属于静态展示配置，
    // 服务端未保存时沿用本地快照，避免水合后卡片丢失封面与入口。
    const localById = new Map(dataProjects.projects.map((p) => [p.id, p]))
    const merged = projectsData.map((p) => {
      const local = localById.get(p.id)
      return local ? { ...local, ...p, cover: p.cover || local.cover, github: p.github || local.github } : p
    })
    replace(dataProjects.projects, merged)
  }
  if (momentsData?.length) replace(dataLife.moments, momentsData)
  if (tripsData?.length) replace(dataLife.trips, tripsData)
  if (tracksData?.length) replace(dataLife.playlist, tracksData)
  if (friendsData) replace(dataMe.friends, friendsData)
  if (awardsData?.length) replace(dataSite.awards, awardsData)
  if (skillsData?.length) {
    // 服务端旧快照可能缺新增字段（如 keywords）：按 key 用本地快照补齐，避免前台整页报错
    const merged = skillsData.map((s) => {
      const local = dataSite.skillGroups.find((g) => g.key === (s as { key?: string }).key)
      return local ? { ...local, ...s, keywords: s.keywords?.length ? s.keywords : local.keywords } : s
    })
    replace(dataSite.skillGroups, merged)
  }
  if (danmakuData?.length) replace(dataMe.danmakuSeeds, danmakuData)
  if (resourcesData) replace(dataWork.resourceFiles, resourcesData)

  // 后台「个人中心 → 资料」保存后要真的反映到前台：前台页面直接 import data/site.ts 的 profile，
  // 这里按白名单把服务端字段原地覆盖，避免把多余字段写进静态数据对象。
  if (profileData && typeof profileData === 'object') {
    const target = dataSite.profile as unknown as Record<string, unknown>
    for (const key of ['name', 'latin', 'handle', 'role', 'tagline', 'location', 'hometown', 'age', 'status', 'availability', 'email', 'wechat', 'phone', 'bio', 'keywords', 'avatar', 'socials']) {
      if (profileData[key as keyof typeof profileData] !== undefined) target[key] = profileData[key as keyof typeof profileData]
    }
  }
}
