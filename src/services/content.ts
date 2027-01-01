/**
 * 内容仓储（fx.md B1 / B3）。
 *
 * 现在所有内容的真实来源还是 src/data/*.ts —— 这一点不掩饰：
 * 后台的「发布 / 下架 / 草稿」在没有服务端之前不可能真的写进任何数据库。
 * 这里先把**读接口**定型：返回类型和现有数据完全同构，
 * 接上 GET /api/* 之后，页面只需要把 `contents` 的 import 换掉，不用改渲染。
 *
 * 写接口（upsert / 状态机 / 乐观锁 version）在未接入时统一抛 NotSupportedError，
 * 由 UI 明确提示「演示模式：不会真的保存」。
 */
import { articles, type Article } from '@/data/articles'
import { loveRecords, moments, playlist, trips } from '@/data/life'
import { friends, platforms } from '@/data/me'
import { danmakuSeeds } from '@/data/me'
import { projects } from '@/data/projects'
import { awards, education, research, skillGroups, stats } from '@/data/site'
import { resourceFiles, toolboxGroups } from '@/data/work'
import { serverConfig } from './config'
import { apiJson, apiJsonSafe, NotSupportedError } from './http'

export type ContentDomain =
  | 'articles'
  | 'projects'
  | 'moments'
  | 'trips'
  | 'tracks'
  | 'friends'
  | 'awards'
  | 'skills'
  | 'resources'
  | 'danmaku'
  | 'love'
  | 'media'

export type PublishStatus = 'draft' | 'pending' | 'published' | 'hidden'

export interface ContentRepository {
  origin: 'local' | 'server'
  /** 读：返回与各数据模块同构的数组，页面无感切换 */
  list: <K extends ContentDomain>(domain: K) => Promise<DomainData[K]>
  /** 后台读：scope=admin 时返回全量（含草稿），需登录 */
  listAdmin: <K extends ContentDomain>(domain: K) => Promise<DomainData[K]>
  /** 新建（X-02 / BE-04）：后台与前台投稿共用，未接服务端时抛 NotSupportedError */
  create: (domain: ContentDomain, id: string, payload: Record<string, unknown>) => Promise<{ id: string; version: number; status: PublishStatus }>
  /** 写（B3）：未接入服务端时抛 NotSupportedError */
  upsert: (domain: ContentDomain, id: string, payload: unknown, version?: number) => Promise<unknown>
  /** 状态机（B3）：草稿 → 待审 → 已发布 → 已隐藏 */
  setStatus: (domain: ContentDomain, id: string, status: PublishStatus) => Promise<unknown>
  /** 删除（服务端为软删除：状态置为 hidden，仍可重新发布） */
  remove: (domain: ContentDomain, id: string) => Promise<unknown>
  /** 发布前预检（不落库）：返回字段级问题，供保存前定位 */
  validate: (domain: ContentDomain, id: string, payload: Record<string, unknown>) => Promise<{ ok: boolean; issues: { field: string; message: string }[] }>
  /** 批量发布/下线（单次 ≤ 50），逐条走守卫，返回成功/失败汇总 */
  batchStatus: (domain: ContentDomain, ids: string[], status: PublishStatus) => Promise<{ changed: number; failed: { id: string; reason: string }[] }>
}

export type DomainData = {
  articles: typeof articles
  projects: typeof projects
  moments: typeof moments
  trips: typeof trips
  tracks: typeof playlist
  friends: typeof friends
  awards: typeof awards
  skills: typeof skillGroups
  resources: typeof resourceFiles
  danmaku: typeof danmakuSeeds
  love: typeof loveRecords
  media: typeof platforms
}

const localSnapshot: DomainData = {
  articles,
  projects,
  moments,
  trips,
  tracks: playlist,
  friends,
  awards,
  skills: skillGroups,
  resources: resourceFiles,
  danmaku: danmakuSeeds,
  love: loveRecords,
  media: platforms,
}

export const localContent: ContentRepository = {
  origin: 'local',
  async list(domain) {
    return localSnapshot[domain]
  },
  async listAdmin(domain) {
    return localSnapshot[domain]
  },
  async create() {
    throw new NotSupportedError('内容新建')
  },
  async upsert() {
    throw new NotSupportedError('内容写入')
  },
  async setStatus() {
    throw new NotSupportedError('发布状态变更')
  },
  async remove() {
    throw new NotSupportedError('内容删除')
  },
  async validate() {
    throw new NotSupportedError('内容预检')
  },
  async batchStatus() {
    throw new NotSupportedError('批量状态变更')
  },
}

export const remoteContent: ContentRepository = {
  origin: 'server',
  async list<K extends ContentDomain>(domain: K): Promise<DomainData[K]> {
    const data = await apiJsonSafe<DomainData[K]>(`/api/content/${domain}`)
    // 接口挂了也不能让页面空掉：回落本地快照
    return data ?? (localSnapshot[domain] as DomainData[K])
  },
  async listAdmin<K extends ContentDomain>(domain: K): Promise<DomainData[K]> {
    // 后台列表失败必须显式报错：静默回落到本地快照会让「删除/发布」看起来生效了但没有落库。
    // no-store：写操作后立刻重新拉取，避免 30s HTTP 缓存把旧 version 带回来触发 409。
    const data = await apiJson<{ items: DomainData[K] }>(`/api/content/${domain}?scope=admin&limit=200`, { cache: 'no-store' })
    return data.items
  },
  create: (domain, id, payload) => apiJson<{ id: string; version: number; status: PublishStatus }>('/api/content', { method: 'POST', body: JSON.stringify({ domain, id, payload }) }),
  upsert: (domain, id, payload, version) =>
    apiJson(`/api/content/${domain}/${id}`, {
      method: 'PUT',
      headers: version ? { 'If-Match': `"${version}"` } : {},
      body: JSON.stringify({ payload }),
    }),
  setStatus: (domain, id, status) =>
    apiJson(`/api/content/${domain}/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) }),
  remove: (domain, id) => apiJson(`/api/content/${domain}/${id}`, { method: 'DELETE' }),
  validate: (domain, id, payload) => apiJson(`/api/content/${domain}/${id}/validate`, { method: 'POST', body: JSON.stringify({ payload }) }),
  batchStatus: (domain, ids, status) => apiJson('/api/content/batch-status', { method: 'POST', body: JSON.stringify({ domain, ids, status }) }),
}

/** 服务端未配置时直接用本地快照，页面永远拿得到数据 */
export const contents: ContentRepository = serverConfig.enabled ? remoteContent : localContent

/** 后台用中文标签展示状态，接口用英文枚举；两处只在这里转换，避免漂移 */
export const STATUS_LABELS: Record<PublishStatus, string> = {
  draft: '草稿',
  pending: '待审核',
  published: '已发布',
  hidden: '已下线',
}

/** 后台文章的强类型视图：状态与 version 只在服务端返回，不能混进前台 Article。 */
export type ArticleStatus = PublishStatus

export type AdminArticle = Article & {
  status: ArticleStatus
  version: number
  updatedAt?: string
  createdAt?: string
  words?: number
  comments?: number
}

/** 后台文章列表：必须拿 scope=admin 才有草稿；未登录时服务端会静默降级，故不能替代路由守卫。 */
export async function listAdminArticles(): Promise<AdminArticle[]> {
  if (!serverConfig.enabled) throw new NotSupportedError('后台文章读取')
  const data = await apiJson<{ items: AdminArticle[] }>('/api/content/articles?scope=admin&limit=200', { cache: 'no-store' })
  return data.items
}

/** 单篇读取：404 不吞，由编辑器提示「文章不存在或已被删除」。 */
export async function getArticle(id: string): Promise<AdminArticle> {
  if (!serverConfig.enabled) throw new NotSupportedError('后台文章读取')
  return apiJson<AdminArticle>(`/api/content/articles/${id}`)
}

export function toServerStatus(label: string): PublishStatus {
  const entry = (Object.entries(STATUS_LABELS) as [PublishStatus, string][]).find(([, v]) => v === label)
  return entry?.[0] ?? 'draft'
}

/** 给后台「模块开关」页用的静态概览（B1 接入后换成 /api/content/meta） */
export const contentMeta = { education, research, stats, toolboxGroups }
