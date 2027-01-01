import { ArrowUpCircle, Eye, EyeOff, FileText, ImagePlus, ImageOff, Loader2, MapPin, Pencil, Pin, Play, Plus, Star, Trash2, Video } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, lazy, Suspense } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { adminArticles, adminPosts, adminProjects } from '@/admin/data'
import {
  AButton,
  AdminModal,
  Badge,
  EmptyState,
  Field,
  IconButton,
  Input,
  LoadState,
  PageTitle,
  Panel,
  ReadOnlyNotice,
  SearchBox,
  Select,
  Status,
  TableHead,
  Tabs,
  Textarea,
  Toggle,
} from '@/admin/ui'
import { ConfirmDialog } from '@/admin/components/ConfirmDialog'
import { MediaPicker } from '@/admin/components/MediaPicker'
import { cn, newId } from '@/lib/utils'
import { STORAGE_KEYS, readStored } from '@/lib/storage'
import { STATUS_LABELS, contents, toServerStatus, type PublishStatus } from '@/services/content'
import { apiUrl, serverConfig } from '@/services/config'
import { getIntegrations, syncGithubReadme, syncWechatArticle, type IntegrationsState } from '@/services/adminx'

/** L1 回滚入口：mode='json' 时保留旧的 JSON 弹窗（design P4-5）。 */
const BlogEditorDrawer = lazy(() => import('@/admin/editor/BlogEditorDrawer'))

type Tab = 'articles' | 'projects' | 'moments'

type ArticleRow = {
  id: string
  title: string
  category: string
  status: string
  views: number
  comments: number
  date: string
  words: number
  abstract: string
  tags?: string[]
  /** 与标题对应的真实封面（站内路径或后台直传地址） */
  cover?: string
  version?: number
  /** 结构化正文（sections）序列化结果，编辑弹窗里可直接改并回写服务端 */
  sectionsText?: string
}

type ProjectRow = {
  id: string
  title: string
  en?: string
  role?: string
  period?: string
  category: string
  status: string
  award?: string
  summary?: string
  featured: boolean
  views: number
  stars: number
  stack: string[]
  tags?: string[]
  bullets?: { k: string; v: string }[]
  metrics?: { label: string; value: string }[]
  accent: string
  motif?: string
  cover?: string
  demo?: string
  github?: string
  updated: string
  version?: number
}

type ProjectDraft = {
  title: string
  en: string
  role: string
  period: string
  category: string
  status: string
  award: string
  summary: string
  stackText: string
  tagsText: string
  bulletsText: string
  metricsText: string
  accent: string
  motif: string
  featured: boolean
  cover: string
  demo: string
  github: string
}

type MediaItem = { label: string; kind: 'photo' | 'video'; poster?: string }

type MomentRow = {
  id: string
  date: string
  text: string
  tag: string
  place: string
  visibility: string
  likes: number
  comments: number
  pinned: boolean
  status: string
  media: MediaItem[]
  version?: number
}

type Raw = Record<string, unknown>

const real = serverConfig.enabled
const DEMO_NOTE = '当前未配置服务端（VITE_API_BASE），新建、编辑、发布、下架、删除等写操作已禁用。'

const STATUS_FILTERS = ['全部', '已发布', '待审核', '草稿', '已下线']
const STATUS_OPTIONS = ['草稿', '待审核', '已发布', '已下线']

/** 与服务端状态机保持一致；前端提前挡住非法迁移，避免提交后才报 422 */
const TRANSITIONS: Record<string, string[]> = {
  草稿: ['待审核', '已发布', '已下线'],
  待审核: ['草稿', '已发布', '已下线'],
  已发布: ['已下线', '草稿'],
  已下线: ['草稿', '已发布'],
}

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)
const num = (v: unknown) => (typeof v === 'number' ? v : 0)
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const pairList = (v: unknown, a: string, b: string): Record<string, string>[] =>
  Array.isArray(v)
    ? v
      .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
      .map((x) => ({ [a]: str(x[a]), [b]: str(x[b]) }))
      .filter((x) => x[a] && x[b])
    : []
const splitList = (raw: string) => raw.split(/[,，、\n]/).map((s) => s.trim()).filter(Boolean)
const parsePairs = (raw: string, left: string, right: string) =>
  raw.split('\n').map((line) => {
    const index = line.indexOf('|')
    if (index < 0) return null
    return { [left]: line.slice(0, index).trim(), [right]: line.slice(index + 1).trim() }
  }).filter((x): x is Record<string, string> => Boolean(x?.[left] && x?.[right]))
const blankProjectDraft = (): ProjectDraft => ({
  title: '',
  en: '',
  role: '',
  period: '',
  category: '项目',
  status: '草稿',
  award: '',
  summary: '',
  stackText: '',
  tagsText: '',
  bulletsText: '',
  metricsText: '',
  accent: 'rgb(var(--c-coral))',
  motif: 'grid',
  featured: false,
  cover: '',
  demo: '',
  github: '',
})
const statusLabel = (s?: string) => (s && STATUS_LABELS[s as PublishStatus]) || s || '草稿'
const today = () => new Date().toISOString().slice(0, 10)
const parseLines = (raw: string) => raw.split('\n').map((s) => s.trim()).filter(Boolean)
/** 前台只渲染 http(s) 直链与站内 / 路径，后台先挡住非法输入，避免发出去是破图 */
const isMediaUrl = (s: string) => /^(https?:\/\/|\/)/i.test(s)
/** 一个地方解析「配图 / 视频 / 封面」，Compose 发布、实时预览、编辑弹窗共用，避免三处逻辑漂移 */
const buildMedia = (images: string, videos: string, poster: string): MediaItem[] => [
  ...parseLines(images).map((label) => ({ label, kind: 'photo' as const })),
  ...parseLines(videos).map((label, i) => ({
    label,
    kind: 'video' as const,
    ...(i === 0 && isMediaUrl(poster.trim()) ? { poster: poster.trim() } : {}),
  })),
]
const ACCENTS = ['rgb(var(--c-grape))', 'rgb(var(--c-rose))', 'rgb(var(--c-sky))', 'rgb(var(--c-lime))']

const demoArticles: ArticleRow[] = adminArticles.map((a) => ({
  id: a.id,
  title: a.title,
  category: a.category,
  status: a.status,
  views: a.views,
  comments: a.comments,
  date: a.date,
  words: a.words,
  abstract: '',
}))

const demoProjects: ProjectRow[] = adminProjects.map((p) => ({
  id: p.id,
  title: p.title,
  category: p.category,
  status: p.status,
  featured: p.featured,
  views: p.views,
  stars: p.stars,
  stack: p.stack,
  accent: p.accent,
  updated: p.updated,
}))

const demoMoments: MomentRow[] = adminPosts.map((p) => ({
  id: p.id,
  date: p.date,
  text: p.text,
  tag: p.tag,
  place: '',
  visibility: p.visibility,
  likes: p.likes,
  comments: p.comments,
  pinned: Boolean(p.pinned),
  status: '已发布',
  media: [],
}))

export default function ContentPage({
  tab,
  setTab,
  show,
}: {
  tab: Tab
  setTab: (t: Tab) => void
  show: (m: string) => void
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('全部')
  const [articles, setArticles] = useState<ArticleRow[]>(real ? [] : demoArticles)
  const [projects, setProjects] = useState<ProjectRow[]>(real ? [] : demoProjects)
  const [moments, setMoments] = useState<MomentRow[]>(real ? [] : demoMoments)
  const [loading, setLoading] = useState(real)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmState, setConfirmState] = useState<{ title: string; onConfirm: () => void | Promise<void> } | null>(null)
  const [integrations, setIntegrations] = useState<IntegrationsState | null>(null)
  const [syncBusy, setSyncBusy] = useState<string | null>(null)
  const [wechatArticleId, setWechatArticleId] = useState('')

  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<ArticleRow | null>(null)
  /** 文章封面弹窗：上传 / 换图 / 粘贴地址 / 移除，保存时只回写 cover 字段（不动正文与版本以外的字段） */
  const [coverTarget, setCoverTarget] = useState<ArticleRow | null>(null)
  const [coverDraft, setCoverDraft] = useState('')
  const [coverSaving, setCoverSaving] = useState(false)

  const openCover = (a: ArticleRow) => {
    setCoverDraft(a.cover ?? '')
    setCoverTarget(a)
  }

  const saveCover = async () => {
    if (!coverTarget) return
    if (!real) return show('未配置服务端，写操作不可用')
    setCoverSaving(true)
    try {
      await contents.upsert('articles', coverTarget.id, { cover: coverDraft.trim() }, coverTarget.version)
      show(coverDraft.trim() ? '封面已更新' : '封面已移除')
      setCoverTarget(null)
      await load(false)
    } catch (err) {
      show(`封面保存失败：${(err as Error).message}`)
    } finally {
      setCoverSaving(false)
    }
  }
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [draft, setDraft] = useState({ title: '', category: '工程手记', status: '草稿', abstract: '', tagsText: '', sectionsText: '[]' })
  /** Markdown 抽屉的编辑目标；mode='json' 时仍走下面的旧弹窗 */
  const [searchParams, setSearchParams] = useSearchParams()
  const [editorTarget, setEditorTarget] = useState<string | null>(() => searchParams.get('editor'))
  const [editorMode] = useState<'md' | 'json'>(() => readStored<'md' | 'json'>(STORAGE_KEYS.adminEditorMode, 'md'))

  const [projectOpen, setProjectOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<ProjectRow | null>(null)
  const [projectDraft, setProjectDraft] = useState<ProjectDraft>(blankProjectDraft)

  const [editingMoment, setEditingMoment] = useState<MomentRow | null>(null)
  const [momentDraft, setMomentDraft] = useState<{ text: string; tag: string; place: string; visibility: string }>({
    text: '',
    tag: '生活',
    place: '',
    visibility: '公开',
  })
  const [editImages, setEditImages] = useState('')
  const [editVideos, setEditVideos] = useState('')
  const [editPoster, setEditPoster] = useState('')

  const [postText, setPostText] = useState('')
  const [postImages, setPostImages] = useState('')
  const [postVideos, setPostVideos] = useState('')
  const [postPoster, setPostPoster] = useState('')
  const [postPlace, setPostPlace] = useState('')
  const [postTag, setPostTag] = useState('生活')
  const [postVisibility, setPostVisibility] = useState('公开')
  const [publishing, setPublishing] = useState(false)
  const [composeError, setComposeError] = useState('')

  /** Compose 里的媒体草稿，实时预览与真正发布共用同一份解析结果 */
  const draftMedia: MediaItem[] = buildMedia(postImages, postVideos, postPoster)

  /** 真实模式下拉全量（含草稿 / 已下线）；演示模式只读本地快照 */
  const load = useCallback(async (spinner = true) => {
    if (!real) {
      setArticles(demoArticles)
      setProjects(demoProjects)
      setMoments(demoMoments)
      setLoading(false)
      setError('')
      return
    }
    if (spinner) setLoading(true)
    setError('')
    try {
      const [articleList, projectList, momentList] = await Promise.all([
        contents.listAdmin('articles'),
        contents.listAdmin('projects'),
        contents.listAdmin('moments'),
      ])
      setArticles(
        (articleList as unknown as Raw[]).map((r) => ({
          id: str(r.id),
          title: str(r.title, '未命名文章'),
          category: str(r.category, '未分类'),
          status: statusLabel(str(r.status)),
          views: num(r.views),
          comments: num(r.comments),
          date: str(r.date) || str(r.updatedAt).slice(0, 10) || '—',
          words: num(r.words),
          abstract: str(r.abstract),
          tags: arr(r.tags),
          cover: str(r.cover),
          version: typeof r.version === 'number' ? r.version : undefined,
          sectionsText: Array.isArray(r.sections) ? JSON.stringify(r.sections, null, 2) : '[]',
        })),
      )
      setProjects(
        (projectList as unknown as Raw[]).map((r) => ({
          id: str(r.id),
          title: str(r.title, '未命名项目'),
          en: str(r.en),
          role: str(r.role),
          period: str(r.period),
          category: str(r.category, '未分类'),
          status: statusLabel(str(r.status)),
          award: str(r.award),
          summary: str(r.summary),
          featured: Boolean(r.featured),
          views: num(r.views),
          stars: num(r.stars),
          stack: arr(r.stack),
          tags: arr(r.tags),
          bullets: pairList(r.bullets, 'k', 'v') as { k: string; v: string }[],
          metrics: pairList(r.metrics, 'label', 'value') as { label: string; value: string }[],
          accent: str(r.accent, 'rgb(var(--c-lime))'),
          motif: str(r.motif, 'grid'),
          cover: str(r.cover),
          demo: str(r.demo),
          github: str(r.github),
          updated: str(r.updatedAt).slice(0, 10) || '—',
          version: typeof r.version === 'number' ? r.version : undefined,
        })),
      )
      setMoments(
        (momentList as unknown as Raw[]).map((r) => ({
          id: str(r.id),
          date: str(r.date) || str(r.time) || '—',
          text: str(r.text),
          tag: str(r.tag) || arr(r.tags)[0] || '生活',
          place: str(r.place),
          visibility: str(r.visibility, '公开'),
          likes: num(r.likes),
          comments: Array.isArray(r.comments) ? r.comments.length : num(r.comments),
          pinned: Boolean(r.pinned),
          status: statusLabel(str(r.status)),
          media: Array.isArray(r.media)
            ? (r.media as { label: unknown; kind: unknown; poster?: unknown }[])
              .filter((x): x is { label: string; kind: 'photo' | 'video'; poster?: unknown } =>
                !!x && typeof x.label === 'string' && (x.kind === 'photo' || x.kind === 'video'),
              )
              .map((x) => ({
                label: x.label,
                kind: x.kind,
                ...(typeof x.poster === 'string' && x.poster ? { poster: x.poster } : {}),
              }))
            : [],
          version: typeof r.version === 'number' ? r.version : undefined,
        })),
      )
    } catch (err) {
      setError(`内容列表加载失败：${(err as Error).message}`)
    } finally {
      if (spinner) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // 抽屉与 URL 双向对齐：刷新后仍能回到同一篇，关闭后不残留 ?editor=
  useEffect(() => {
    const next = new URLSearchParams(searchParams)
    if (editorTarget) next.set('editor', editorTarget)
    else next.delete('editor')
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true })
  }, [editorTarget, searchParams, setSearchParams])

  // 切 Tab 时重置筛选，避免把「文章」的关键字带到「动态」
  useEffect(() => {
    setQuery('')
    setStatus('全部')
  }, [tab])

  // 同步状态：读取真实集成配置，未配置时按钮禁用并说明去「系统设置 → 集成」
  useEffect(() => {
    if (!real) return
    let alive = true
    getIntegrations()
      .then((value) => {
        if (alive && value) setIntegrations(value)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!wechatArticleId) {
      const first = articles.find((a) => a.status === '已发布')
      if (first) setWechatArticleId(first.id)
    }
  }, [articles, wechatArticleId])

  const syncReadmeNow = async () => {
    if (syncBusy) return
    setSyncBusy('github')
    try {
      const result = await syncGithubReadme()
      show(`README 已${result.action === 'updated' ? '更新' : '创建'}：${result.path} · ${result.articles} 篇文章 / ${result.projects} 个项目`)
    } catch (err) {
      show(`README 同步失败：${(err as Error).message}`)
    } finally {
      setSyncBusy(null)
    }
  }

  const syncWechatNow = async () => {
    if (syncBusy) return
    if (!wechatArticleId) return show('请选择要同步的文章')
    setSyncBusy('wechat')
    try {
      const result = await syncWechatArticle(wechatArticleId)
      show(`已同步到公众号草稿箱：${result.title}${result.mediaId ? ` · ${result.mediaId}` : ''}`)
    } catch (err) {
      show(`公众号草稿同步失败：${(err as Error).message}`)
    } finally {
      setSyncBusy(null)
    }
  }

  const keyword = query.trim().toLowerCase()
  const filteredArticles = useMemo(
    () =>
      articles.filter(
        (a) => (status === '全部' || a.status === status) && `${a.title} ${a.category}`.toLowerCase().includes(keyword),
      ),
    [articles, status, keyword],
  )
  const filteredProjects = useMemo(
    () =>
      projects.filter(
        (p) => (status === '全部' || p.status === status) && `${p.title} ${p.category} ${p.stack.join(' ')}`.toLowerCase().includes(keyword),
      ),
    [projects, status, keyword],
  )
  const filteredMoments = useMemo(
    () =>
      moments.filter(
        (m) => (status === '全部' || m.status === status) && `${m.text} ${m.tag}`.toLowerCase().includes(keyword),
      ),
    [moments, status, keyword],
  )

  const runAction = async (key: string, task: () => Promise<unknown>, ok: string, fail: string) => {
    if (!real) return show('未配置服务端，写操作不可用')
    if (busy) return
    setBusy(key)
    try {
      await task()
      await load(false)
      show(ok)
    } catch (err) {
      show(`${fail}：${(err as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  const changeStatus = (domain: 'articles' | 'projects' | 'moments', row: { id: string; title?: string; status: string }, next: PublishStatus) =>
    runAction(
      `${domain}-${row.id}-status`,
      () => contents.setStatus(domain, row.id, next),
      `「${row.title ?? '内容'}」${next === 'published' ? '已发布' : '已下架'}`,
      '状态更新失败',
    )

  const removeRow = (domain: 'articles' | 'projects' | 'moments', row: { id: string; title: string }) => {
    if (!real) return show('未配置服务端，删除不可用')
    setConfirmState({
      title: row.title,
      onConfirm: () =>
        runAction(
          `${domain}-${row.id}-remove`,
          () => contents.remove(domain, row.id),
          `已删除「${row.title}」（软删除，可在「已下线」中恢复）`,
          '删除失败',
        ),
    })
  }

  const createArticleDraft = async () => {
    if (!real) return show(DEMO_NOTE)
    try {
      // Q-14：新建先落库为草稿，抽屉只处理已有 id 的 PUT，避免「未落库草稿」双状态
      const id = newId('article')
      await contents.create('articles', id, {
        title: '未命名草稿',
        category: '工程手记',
        abstract: '',
        tags: [],
        sections: [],
        status: 'draft',
        date: today(),
        views: 0,
        comments: 0,
        words: 0,
      })
      await load(false)
      setEditorTarget(id)
    } catch (err) {
      show(`新建失败：${(err as Error).message}`)
    }
  }

  const openCreate = () => {
    if (editorMode === 'json') {
      setDraft({ title: '', category: '工程手记', status: '草稿', abstract: '', tagsText: '', sectionsText: '[]' })
      setFormError('')
      setCreating(true)
      return
    }
    void createArticleDraft()
  }

  const openEdit = (a: ArticleRow) => {
    if (editorMode === 'json') {
      setDraft({
        title: a.title,
        category: a.category,
        status: a.status,
        abstract: a.abstract,
        tagsText: (a.tags ?? []).join('、'),
        sectionsText: a.sectionsText ?? '[]',
      })
      setFormError('')
      setEditing(a)
      return
    }
    setEditorTarget(a.id)
  }

  /** 正文是 src/data/articles.ts 的 Section[] 结构，后台用 JSON 直接编辑；
   *  空串视为不改动 / 空正文，非法 JSON 或非数组直接拦下，不写入服务端。 */
  const parseSections = (): unknown[] | null => {
    const raw = draft.sectionsText.trim()
    if (!raw) return []
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      setFormError('正文 JSON 格式错误，请检查引号与逗号')
      return null
    }
    if (!Array.isArray(parsed)) {
      setFormError('正文必须是 Section 数组（[{ id, title, subs: [...] }]）')
      return null
    }
    return parsed
  }

  const saveArticle = async () => {
    if (!draft.title.trim()) return setFormError('标题不能为空')
    if (!real) return setFormError(DEMO_NOTE)
    if (saving) return
    const sections = parseSections()
    if (!sections) return
    setSaving(true)
    setFormError('')
    const payload = {
      title: draft.title.trim(),
      category: draft.category,
      abstract: draft.abstract,
      tags: splitList(draft.tagsText),
      sections,
    }
    const targetStatus = toServerStatus(draft.status)
    try {
      const targetId = editing?.id ?? newId('article')
      // 需求 5.2.3：发布前先预检，字段错误定位到具体项并中止
      if (targetStatus === 'published') {
        const pre = await contents.validate('articles', targetId, payload)
        if (!pre.ok) {
          const issue = pre.issues[0]
          setFormError(`发布校验未通过：${issue ? `${issue.field} — ${issue.message}` : '请检查必填项（标题 / 分类 / 章节 / 标签）'}`)
          return
        }
      }
      if (editing) {
        // 元数据与结构化正文一起走乐观锁 upsert，状态单独走状态机（BE-04）
        await contents.upsert('articles', editing.id, payload, editing.version)
        if (draft.status !== editing.status) {
          await contents.setStatus('articles', editing.id, targetStatus)
        }
        show(`文章「${draft.title.trim()}」已保存`)
      } else {
        await contents.create('articles', targetId, {
          ...payload,
          status: targetStatus,
          date: today(),
          views: 0,
          comments: 0,
          words: 0,
        })
        show(`文章「${draft.title.trim()}」已创建`)
      }
      setCreating(false)
      setEditing(null)
      await load(false)
    } catch (err) {
      setFormError(`保存失败：${(err as Error).message}`)
      show(`保存失败：${(err as Error).message}`)
    } finally {
      setSaving(false)
    }
  }

  const projectToDraft = (p: ProjectRow): ProjectDraft => ({
    title: p.title,
    en: p.en ?? '',
    role: p.role ?? '',
    period: p.period ?? '',
    category: p.category,
    status: p.status,
    award: p.award ?? '',
    summary: p.summary ?? '',
    stackText: p.stack.join('、'),
    tagsText: (p.tags ?? []).join('、'),
    bulletsText: (p.bullets ?? []).map((x) => `${x.k}|${x.v}`).join('\n'),
    metricsText: (p.metrics ?? []).map((x) => `${x.label}|${x.value}`).join('\n'),
    accent: p.accent,
    motif: p.motif ?? 'grid',
    featured: p.featured,
    cover: p.cover ?? '',
    demo: p.demo ?? '',
    github: p.github ?? '',
  })

  const saveProject = async () => {
    if (!projectDraft.title.trim()) return setFormError('项目标题不能为空')
    if (!splitList(projectDraft.tagsText).length) return setFormError('请至少填写一个项目标签（发布必填）')
    if (!real) return setFormError(DEMO_NOTE)
    if (saving) return
    const payload = {
      title: projectDraft.title.trim(),
      en: projectDraft.en.trim(),
      role: projectDraft.role.trim(),
      period: projectDraft.period.trim(),
      category: projectDraft.category.trim() || '项目',
      award: projectDraft.award.trim(),
      summary: projectDraft.summary.trim(),
      stack: splitList(projectDraft.stackText),
      tags: splitList(projectDraft.tagsText),
      bullets: parsePairs(projectDraft.bulletsText, 'k', 'v'),
      metrics: parsePairs(projectDraft.metricsText, 'label', 'value'),
      accent: projectDraft.accent.trim() || 'rgb(var(--c-lime))',
      motif: projectDraft.motif,
      featured: projectDraft.featured,
      cover: projectDraft.cover.trim(),
      demo: projectDraft.demo.trim(),
      github: projectDraft.github.trim(),
    }
    const targetStatus = toServerStatus(projectDraft.status)
    const targetId = editingProject?.id ?? newId('project')
    setSaving(true)
    setFormError('')
    try {
      if (targetStatus === 'published') {
        const pre = await contents.validate('projects', targetId, payload)
        if (!pre.ok) {
          const issue = pre.issues[0]
          setFormError(`发布校验未通过：${issue ? `${issue.field} — ${issue.message}` : '请检查标题与标签'}`)
          return
        }
      }
      if (editingProject) {
        await contents.upsert('projects', editingProject.id, payload, editingProject.version)
        if (projectDraft.status !== editingProject.status) {
          await contents.setStatus('projects', editingProject.id, targetStatus)
        }
        show('项目已保存')
      } else {
        await contents.create('projects', targetId, {
          ...payload,
          status: targetStatus,
          views: 0,
          stars: 0,
        })
        show('项目已创建')
      }
      setProjectOpen(false)
      setEditingProject(null)
      await load(false)
    } catch (err) {
      setFormError(`保存失败：${(err as Error).message}`)
      show(`保存失败：${(err as Error).message}`)
    } finally {
      setSaving(false)
    }
  }

  const publishMoment = async () => {
    if (!real) return show('未配置服务端，发布不可用')
    const text = postText.trim()
    if (!text) return setComposeError('先说点什么吧')
    if (text.length > 500) return setComposeError('动态内容最多 500 字，请先精简一下')
    if (publishing) return
    const urls = [...draftMedia.map((x) => x.label), ...(postPoster.trim() ? [postPoster.trim()] : [])]
    const invalid = urls.find((u) => !isMediaUrl(u))
    if (invalid) return setComposeError(`媒体链接需以 http(s):// 或 / 开头：${invalid}`)
    const tag = postTag.trim() || '生活'
    setPublishing(true)
    setComposeError('')
    try {
      await contents.create('moments', newId('moment'), {
        text,
        tag,
        tags: [tag],
        place: postPlace.trim(),
        time: today(),
        date: today(),
        visibility: postVisibility,
        pinned: false,
        likes: 0,
        comments: [],
        accent: ACCENTS[moments.length % ACCENTS.length],
        status: 'published',
        media: draftMedia,
      })
      setPostText('')
      setPostImages('')
      setPostVideos('')
      setPostPoster('')
      setPostPlace('')
      setPostTag('生活')
      setPostVisibility('公开')
      await load(false)
      show('动态已发布，前台朋友圈立即可见')
    } catch (err) {
      setComposeError(`发布失败：${(err as Error).message}`)
      show(`发布失败：${(err as Error).message}`)
    } finally {
      setPublishing(false)
    }
  }

  const openMomentEdit = (m: MomentRow) => {
    setMomentDraft({ text: m.text, tag: m.tag, place: m.place, visibility: m.visibility })
    setEditImages(m.media.filter((x) => x.kind === 'photo').map((x) => x.label).join('\n'))
    setEditVideos(m.media.filter((x) => x.kind === 'video').map((x) => x.label).join('\n'))
    setEditPoster(m.media.find((x) => x.kind === 'video')?.poster ?? '')
    setFormError('')
    setEditingMoment(m)
  }

  const saveMoment = async () => {
    if (!editingMoment) return
    if (!momentDraft.text.trim()) return setFormError('动态内容不能为空')
    if (!real) return setFormError(DEMO_NOTE)
    if (saving) return
    const tag = momentDraft.tag.trim() || '生活'
    const media = buildMedia(editImages, editVideos, editPoster)
    const badUrl = media.find((x) => !isMediaUrl(x.label))?.label || (editPoster.trim() && !isMediaUrl(editPoster.trim()) ? editPoster.trim() : '')
    if (badUrl) return setFormError(`媒体链接需以 http(s):// 或 / 开头：${badUrl}`)
    setSaving(true)
    setFormError('')
    try {
      await contents.upsert(
        'moments',
        editingMoment.id,
        {
          text: momentDraft.text.trim(),
          tag,
          tags: [tag],
          place: momentDraft.place.trim(),
          visibility: momentDraft.visibility,
          media,
        },
        editingMoment.version,
      )
      setEditingMoment(null)
      setSaving(false)
      await load(false)
      show('动态已保存')
    } catch (err) {
      setFormError(`保存失败：${(err as Error).message}`)
      show(`保存失败：${(err as Error).message}`)
    } finally {
      setSaving(false)
    }
  }

  const statusOptions = editing ? [editing.status, ...(TRANSITIONS[editing.status] ?? [])].filter((v, i, a) => a.indexOf(v) === i) : STATUS_OPTIONS
  const projectStatusOptions = editingProject
    ? [editingProject.status, ...(TRANSITIONS[editingProject.status] ?? [])].filter((v, i, a) => a.indexOf(v) === i)
    : STATUS_OPTIONS

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <SearchBox value={query} onChange={setQuery} placeholder="搜索标题 / 分类" className="w-44" />
      <Select value={status} onChange={(e) => setStatus(e.target.value)} className="mt-0 w-28 py-1.5 text-[11px]">
        {STATUS_FILTERS.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </Select>
    </div>
  )

  const publishedCount =
    articles.filter((a) => a.status === '已发布').length +
    projects.filter((p) => p.status === '已发布').length +
    moments.filter((m) => m.status === '已发布').length
  const unpublishedCount = articles.length + projects.length + moments.length - publishedCount

  return (
    <div className="space-y-4">
      <PageTitle
        kicker="Content"
        title="内容管理"
        desc={real ? '列表与状态来自服务端；保存走乐观锁，发布 / 下架走状态机。' : '当前为演示只读数据：写操作全部禁用，不会伪装成功。'}
        right={
          <>
            <Link to="/learn" className="text-[11.5px] text-admin-muted transition hover:text-admin-ink">
              查看前台
            </Link>
            {tab === 'articles' && (
              <AButton
                variant="primary"
                icon={<Plus size={13} />}
                onClick={openCreate}
                disabled={!real}
                title={real ? '' : '未配置服务端：不能新建'}
              >
                新建文章
              </AButton>
            )}
            {tab === 'projects' && (
              <AButton
                variant="primary"
                icon={<Plus size={13} />}
                onClick={() => {
                  setEditingProject(null)
                  setProjectDraft(blankProjectDraft())
                  setFormError('')
                  setProjectOpen(true)
                }}
                disabled={!real}
                title={real ? '' : '未配置服务端：不能新建'}
              >
                新建项目
              </AButton>
            )}
          </>
        }
      />

      <ReadOnlyNotice show={!real}>
        {DEMO_NOTE} 配置 <span className="font-mono text-[9.5px]">VITE_API_BASE</span> 并登录后自动切换到真实接口。
      </ReadOnlyNotice>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: '已发布内容', value: publishedCount, note: '文章 + 项目 + 动态' },
          { label: '草稿 / 待审 / 下线', value: unpublishedCount, note: '按服务端状态统计' },
          { label: '文章总浏览', value: articles.reduce((s, a) => s + (a.views || 0), 0).toLocaleString(), note: '后端字段 views' },
          { label: '项目推荐位', value: String(projects.filter((p) => p.featured).length), note: 'featured=true' },
        ].map((s) => (
          <div key={s.label} className="flex items-center justify-between rounded-[18px] border-1.5 border-ink bg-cream px-3.5 py-3 shadow-hard-sm">
            <div>
              <p className="text-[10.5px] text-admin-muted">{s.label}</p>
              <p className="mt-1.5 font-display text-[23px] font-extrabold leading-none">{s.value}</p>
            </div>
            <span className="text-right text-[9.5px] leading-tight text-admin-muted">{s.note}</span>
          </div>
        ))}
      </div>

      <Tabs
        value={tab}
        onChange={(v) => setTab(v as Tab)}
        items={[
          { key: 'articles', label: '文章', count: articles.length },
          { key: 'projects', label: '项目', count: projects.length },
          { key: 'moments', label: '动态', count: moments.length },
        ]}
      />

      {tab === 'articles' && (
        <Panel
          kicker="Articles"
          title="文章列表"
          desc={`共 ${articles.length} 篇 · 已发布 ${articles.filter((a) => a.status === '已发布').length} 篇`}
          flush
          right={toolbar}
        >
          <LoadState loading={loading} error={error} onRetry={() => void load()} label="正在加载文章…">
            <div className="overflow-x-auto no-scrollbar">
              <div className="admin-zebra min-w-[880px]">
                <TableHead cols={['封面', '标题', '分类', '状态', '浏览', '评论', '更新', '操作']} template="72px minmax(0,1fr) 96px 78px 58px 52px 86px 170px" />
                {filteredArticles.map((a) => {
                  const statusKey = `articles-${a.id}-status`
                  const removeKey = `articles-${a.id}-remove`
                  const published = a.status === '已发布'
                  const coverHref = a.cover ? (a.cover.startsWith('/api/') ? apiUrl(a.cover) : a.cover) : ''
                  return (
                    <div
                      key={a.id}
                      className="grid grid-cols-[72px_minmax(0,1fr)_96px_78px_58px_52px_86px_170px] items-center gap-3 border-b border-ink/10 px-4 py-2.5 text-[11.5px] last:border-0 hover:bg-lime/20"
                    >
                      <button
                        type="button"
                        onClick={() => openCover(a)}
                        title={a.cover ? '更换封面' : '设置封面'}
                        aria-label={`${a.cover ? '更换' : '设置'}《${a.title}》的封面`}
                        className="flex h-11 w-[60px] items-center justify-center overflow-hidden rounded-md border-1.5 border-ink/20 bg-paper text-admin-muted transition hover:border-ink hover:bg-lime"
                      >
                        {coverHref ? (
                          <img src={coverHref} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <ImageOff size={14} />
                        )}
                      </button>
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText size={13} className="shrink-0 text-admin-muted" />
                        <span className="truncate font-medium" title={a.title}>
                          {a.title}
                        </span>
                        {busy === statusKey && <Loader2 size={11} className="shrink-0 animate-spin text-admin-muted" />}
                      </div>
                      <span className="truncate text-[10.5px] text-admin-muted">{a.category}</span>
                      <Status>{a.status}</Status>
                      <span className="font-mono text-[10.5px] text-admin-muted">{a.views.toLocaleString()}</span>
                      <span className="font-mono text-[10.5px] text-admin-muted">{a.comments}</span>
                      <span className="font-mono text-[9.5px] text-admin-muted">{a.date}</span>
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/learn/${a.id}`}
                          aria-label="预览"
                          title="预览前台文章"
                          className="flex h-7 w-7 items-center justify-center rounded-md border-1.5 border-ink/20 text-ink/60 transition hover:border-ink hover:bg-lime hover:text-ink"
                        >
                          <Eye size={12} />
                        </Link>
                        <IconButton
                          label={published ? '下架' : '发布'}
                          disabled={!real || busy !== null}
                          onClick={() => void changeStatus('articles', a, published ? 'hidden' : 'published')}
                        >
                          {published ? <EyeOff size={12} /> : <ArrowUpCircle size={12} />}
                        </IconButton>
                        <IconButton
                          label="编辑"
                          disabled={!real || busy !== null}
                          onClick={() => openEdit(a)}
                        >
                          <Pencil size={12} />
                        </IconButton>
                        <IconButton
                          label="删除"
                          disabled={!real || busy !== null}
                          className="hover:border-coral/60 hover:text-admin-danger"
                          onClick={() => removeRow('articles', a)}
                        >
                          {busy === removeKey ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                        </IconButton>
                      </div>
                    </div>
                  )
                })}
                {filteredArticles.length === 0 && (
                  <EmptyState title={articles.length ? '没有匹配的文章' : '还没有文章'} desc={articles.length ? '试试换个关键字或状态筛选' : '新建一篇文章后会出现在这里'} />
                )}
              </div>
            </div>
          </LoadState>
        </Panel>
      )}

      {tab === 'projects' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[18px] border-1.5 border-ink bg-cream px-3.5 py-2.5 shadow-hard-sm">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-admin-muted">
              PROJECTS / {filteredProjects.length} OF {projects.length}
            </span>
            {toolbar}
          </div>
          <LoadState loading={loading} error={error} onRetry={() => void load()} label="正在加载项目…">
            {filteredProjects.length === 0 ? (
              <div className="rounded-[18px] border-1.5 border-dashed border-ink/20 bg-cream/60">
                <EmptyState title={projects.length ? '没有匹配的项目' : '还没有项目'} desc={projects.length ? '试试换个关键字或状态筛选' : '新建项目后会出现在这里'} />
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {filteredProjects.map((p) => {
                  const statusKey = `projects-${p.id}-status`
                  const removeKey = `projects-${p.id}-remove`
                  const featuredKey = `projects-${p.id}-featured`
                  const published = p.status === '已发布'
                  return (
                    <div key={p.id} className="group flex flex-col rounded-[18px] border-1.5 border-ink bg-cream p-4 shadow-hard-sm transition hover:-translate-y-0.5 hover:shadow-hard">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="h-6 w-1.5 shrink-0 rounded-full" style={{ background: p.accent }} />
                          <h3 className="truncate text-[12.5px] font-semibold" title={p.title}>
                            {p.title}
                          </h3>
                        </div>
                        <button
                          aria-label={p.featured ? '取消首页推荐' : '设为首页推荐'}
                          title={real ? (p.featured ? '取消首页推荐' : '设为首页推荐') : '未配置服务端：不可修改'}
                          disabled={!real || busy !== null}
                          onClick={() =>
                            void runAction(
                              featuredKey,
                              () => contents.upsert('projects', p.id, { featured: !p.featured }, p.version),
                              p.featured ? '已取消首页推荐' : '已设为首页推荐',
                              '更新失败',
                            )
                          }
                          className={cn(
                            'shrink-0 rounded-md p-1 transition disabled:cursor-not-allowed disabled:opacity-40',
                            p.featured ? 'text-admin-amber' : 'text-admin-muted/60 hover:text-admin-muted',
                          )}
                        >
                          {busy === featuredKey ? <Loader2 size={13} className="animate-spin" /> : <Star size={13} fill={p.featured ? 'rgb(var(--c-amber))' : 'none'} />}
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {p.stack.length ? (
                          p.stack.slice(0, 5).map((s) => (
                            <span key={s} className="rounded border border-ink/15 px-1.5 py-px font-mono text-[9px] text-admin-muted">
                              {s}
                            </span>
                          ))
                        ) : (
                          <span className="font-mono text-[9px] text-admin-muted">暂无技术栈</span>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px] text-admin-muted">
                        <span>{p.category}</span>
                        <span className="h-2.5 w-px bg-ink/15" />
                        <span>浏览 {p.views}</span>
                        <span>收藏 {p.stars}</span>
                        <span className="ml-auto">{p.updated}</span>
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-dashed border-ink/15 pt-2.5">
                        <Badge tone={p.status === '已发布' ? 'teal' : p.status === '已下线' ? 'neutral' : 'amber'}>{p.status}</Badge>
                        <div className="flex items-center gap-1">
                          <AButton
                            size="sm"
                            variant="soft"
                            disabled={!real || busy !== null}
                            title={real ? '' : '未配置服务端：不可编辑'}
                            onClick={() => {
                              setEditingProject(p)
                              setProjectDraft(projectToDraft(p))
                              setFormError('')
                              setProjectOpen(true)
                            }}
                          >
                            编辑
                          </AButton>
                          <IconButton
                            label={published ? '下架' : '发布'}
                            disabled={!real || busy !== null}
                            onClick={() => void changeStatus('projects', p, published ? 'hidden' : 'published')}
                          >
                            {busy === statusKey ? <Loader2 size={12} className="animate-spin" /> : published ? <EyeOff size={12} /> : <ArrowUpCircle size={12} />}
                          </IconButton>
                          <IconButton
                            label="删除"
                            disabled={!real || busy !== null}
                            className="hover:border-coral/60 hover:text-admin-danger"
                            onClick={() => removeRow('projects', p)}
                          >
                            {busy === removeKey ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                          </IconButton>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </LoadState>
        </div>
      )}

      {tab === 'moments' && (
        <div className="grid gap-3 xl:grid-cols-[1.5fr_1fr]">
          <div className="space-y-3">
            <Panel kicker="Compose" title="发布新动态" desc={real ? '支持图文、多个视频、视频封面与发布位置；发布后立即进入朋友圈流。' : '未配置服务端：编辑框与发布按钮已禁用。'}>
              <Textarea
                value={postText}
                onChange={(e) => {
                  setPostText(e.target.value)
                  if (composeError) setComposeError('')
                }}
                disabled={!real || publishing}
                placeholder={real ? '记录一下今天… 支持换行，发布后会出现在「生活 / 朋友圈」。' : '未配置服务端（VITE_API_BASE），暂时不能发布动态'}
                rows={4}
              />
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="配图链接（每行一个）" hint="图片直链或站内 /image/xx.jpg">
                  <div className="flex items-start gap-2">
                    <ImagePlus size={14} className="mt-2 shrink-0 text-admin-muted" />
                    <Textarea
                      value={postImages}
                      onChange={(e) => setPostImages(e.target.value)}
                      disabled={!real || publishing}
                      rows={2}
                      placeholder="https://…/cover.jpg 或 /image/xx.jpg，每行一条"
                      className="text-[11px]"
                    />
                  </div>
                </Field>
                <Field label="视频链接（每行一个）" hint="mp4/webm 直链可直接播放；视频页地址显示成可点卡片">
                  <div className="flex items-start gap-2">
                    <Video size={14} className="mt-2 shrink-0 text-admin-muted" />
                    <Textarea
                      value={postVideos}
                      onChange={(e) => setPostVideos(e.target.value)}
                      disabled={!real || publishing}
                      rows={2}
                      placeholder="https://…/clip.mp4，每行一条"
                      className="text-[11px]"
                    />
                  </div>
                </Field>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <Field label="视频封面（可选）" hint="视频加载前显示的第一帧">
                  <Input value={postPoster} onChange={(e) => setPostPoster(e.target.value)} disabled={!real || publishing} placeholder="/image/cover.jpg" />
                </Field>
                <Field label="发布位置" hint="显示在时间旁边">
                  <div className="flex items-center gap-2">
                    <MapPin size={13} className="shrink-0 text-admin-muted" />
                    <Input value={postPlace} onChange={(e) => setPostPlace(e.target.value)} disabled={!real || publishing} placeholder="西安 · 实验室" />
                  </div>
                </Field>
                <Field label="标签" hint="显示在动态右上角">
                  <Input value={postTag} onChange={(e) => setPostTag(e.target.value)} disabled={!real || publishing} placeholder="生活" />
                </Field>
              </div>
              <ComposePreview text={postText} tag={postTag} place={postPlace} media={draftMedia} />
              {composeError && <p className="mt-2 text-[10.5px] text-admin-danger">{composeError}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Select
                  value={postVisibility}
                  onChange={(e) => setPostVisibility(e.target.value)}
                  disabled={!real || publishing}
                  className="mt-0 w-28 py-1.5 text-[11px]"
                >
                  <option>公开</option>
                  <option>仅自己</option>
                </Select>
                <span className={cn('text-[10px]', postText.length > 500 ? 'text-admin-danger' : 'text-admin-muted')}>{postText.length} / 500 字</span>
                <span className="text-[10px] text-admin-muted">{draftMedia.filter((x) => x.kind === 'photo').length} 图 · {draftMedia.filter((x) => x.kind === 'video').length} 视频</span>
                <AButton
                  variant="primary"
                  className="ml-auto"
                  disabled={!real || publishing}
                  title={real ? '' : '未配置服务端：不能发布'}
                  onClick={() => void publishMoment()}
                  icon={publishing ? <Loader2 size={12} className="animate-spin" /> : undefined}
                >
                  {publishing ? '发布中…' : '发布动态'}
                </AButton>
              </div>
            </Panel>

            <Panel
              kicker="Timeline"
              title="动态列表"
              desc={`${moments.length} 条 · 置顶 ${moments.filter((m) => m.pinned).length} 条`}
              flush
              right={toolbar}
            >
              <LoadState loading={loading} error={error} onRetry={() => void load()} label="正在加载动态…">
                <div className="divide-y divide-ink/10">
                  {filteredMoments.map((m) => {
                    const statusKey = `moments-${m.id}-status`
                    const removeKey = `moments-${m.id}-remove`
                    const pinKey = `moments-${m.id}-pin`
                    const published = m.status === '已发布'
                    const photoCount = m.media.filter((x) => x.kind === 'photo').length
                    const videoCount = m.media.filter((x) => x.kind === 'video').length
                    return (
                      <div key={m.id} className="px-4 py-3 sm:px-5">
                        <div className="flex flex-wrap items-center gap-2 text-[10px] text-admin-muted">
                          <span className="font-mono">{m.date}</span>
                          <Badge tone="neutral">{m.tag}</Badge>
                          <span>{m.visibility}</span>
                          {m.place && (
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin size={9} /> {m.place}
                            </span>
                          )}
                          {photoCount > 0 && <Badge tone="neutral">🖼 {photoCount}</Badge>}
                          {videoCount > 0 && <Badge tone="neutral">▶ {videoCount}</Badge>}
                          <Status>{m.status}</Status>
                          {m.pinned && <Badge tone="red">置顶</Badge>}
                          <div className="ml-auto flex items-center gap-1">
                            <IconButton
                              label={m.pinned ? '取消置顶' : '置顶'}
                              disabled={!real || busy !== null}
                              onClick={() =>
                                void runAction(
                                  pinKey,
                                  () => contents.upsert('moments', m.id, { pinned: !m.pinned }, m.version),
                                  m.pinned ? '已取消置顶' : '已置顶',
                                  '置顶失败',
                                )
                              }
                            >
                              {busy === pinKey ? <Loader2 size={11} className="animate-spin" /> : <Pin size={11} />}
                            </IconButton>
                            <IconButton label="编辑" disabled={!real || busy !== null} onClick={() => openMomentEdit(m)}>
                              <Pencil size={11} />
                            </IconButton>
                            <IconButton
                              label={published ? '下架' : '发布'}
                              disabled={!real || busy !== null}
                              onClick={() =>
                                void changeStatus('moments', { id: m.id, title: m.text.slice(0, 18) || '这条动态', status: m.status }, published ? 'hidden' : 'published')
                              }
                            >
                              {busy === statusKey ? <Loader2 size={11} className="animate-spin" /> : published ? <EyeOff size={11} /> : <ArrowUpCircle size={11} />}
                            </IconButton>
                            <IconButton
                              label="删除"
                              disabled={!real || busy !== null}
                              className="hover:border-coral/60 hover:text-admin-danger"
                              onClick={() => removeRow('moments', { id: m.id, title: m.text.slice(0, 18) || '这条动态' })}
                            >
                              {busy === removeKey ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
                            </IconButton>
                          </div>
                        </div>
                        <p className="mt-1.5 text-[11.5px] leading-relaxed text-admin-ink/85">{m.text}</p>
                        {m.media.length > 0 && (
                          <p className="mt-1 truncate font-mono text-[9px] text-admin-muted" title={m.media.map((x) => x.label).join('\n')}>
                            {m.media.map((x) => `${x.kind === 'video' ? '▶' : '🖼'} ${x.label}`).join('   ')}
                          </p>
                        )}
                        <p className="mt-1.5 flex items-center gap-3 font-mono text-[9.5px] text-admin-muted">
                          <span>♥ {m.likes}</span>
                          <span>💬 {m.comments}</span>
                        </p>
                      </div>
                    )
                  })}
                  {filteredMoments.length === 0 && (
                    <EmptyState title={moments.length ? '没有匹配的动态' : '还没有动态'} desc={moments.length ? '试试换个关键字或状态筛选' : '发布第一条动态后会出现在这里'} />
                  )}
                </div>
              </LoadState>
            </Panel>
          </div>

          <div className="space-y-3">
            <Panel kicker="Visibility" title="发布规则">
              <ul className="space-y-2 text-[11px] leading-relaxed text-admin-muted">
                <li>· 公开动态会同步到朋友圈流首页，草稿 / 已下线不会出现在前台。</li>
                <li>· 配图、视频都支持多行；链接需以 <span className="font-mono">http(s)://</span> 或 <span className="font-mono">/</span> 开头。</li>
                <li>· mp4 / webm 直链内嵌播放；视频页地址渲染成可点开的卡片；可另填封面图。</li>
                <li>· 发布位置与标签会显示在动态头部；「仅自己」只出现在后台。</li>
                <li>· 置顶动态最多展示 1 条，其余按时间排序；下架后仍保留在后台，可重新发布。</li>
              </ul>
            </Panel>
            <Panel kicker="Status" title="状态说明">
              <div className="space-y-2 text-[11px]">
                {[
                  ['草稿', '仅后台可见，可继续编辑'],
                  ['待审核', '等待人工确认后发布'],
                  ['已发布', '前台 / RSS 可见'],
                  ['已下线', '从前台移除，可恢复'],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-start justify-between gap-2 border-b border-ink/10 pb-1.5 last:border-0">
                    <Status>{k}</Status>
                    <span className="text-right text-[10px] text-admin-muted">{v}</span>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel kicker="Sync" title="同步状态">
              <div className="space-y-2 text-[11px]">
                {[
                  ['GitHub README', integrations?.github.ready ? `已连接 ${integrations.github.owner}/${integrations.github.repo}` : '未配置（系统设置 → 集成）'],
                  ['RSS 订阅源', real ? '服务端 /rss.xml 实时生成' : '未接入'],
                  ['公众号草稿箱', integrations?.wechat.ready ? `已连接 ${integrations.wechat.appId}` : '未配置（系统设置 → 集成）'],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-2">
                    <span className="text-admin-muted">{k}</span>
                    <Badge tone={v.includes('已连接') || v.includes('实时生成') ? 'teal' : 'neutral'}>{v}</Badge>
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-2 border-t border-ink/10 pt-3">
                <AButton
                  size="sm"
                  className="w-full"
                  disabled={!real || !integrations?.github.ready || syncBusy !== null}
                  onClick={() => void syncReadmeNow()}
                >
                  {syncBusy === 'github' ? '同步中…' : '同步 GitHub README'}
                </AButton>
                <Select value={wechatArticleId} onChange={(e) => setWechatArticleId(e.target.value)} disabled={!real || articles.length === 0}>
                  {articles.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </Select>
                <AButton
                  size="sm"
                  className="w-full"
                  disabled={!real || !integrations?.wechat.ready || syncBusy !== null || !wechatArticleId}
                  onClick={() => void syncWechatNow()}
                >
                  {syncBusy === 'wechat' ? '同步中…' : '同步选中文章到公众号草稿'}
                </AButton>
                <p className="text-[9px] leading-relaxed text-admin-muted">
                  连接凭据在「系统设置 → 集成」配置；公众号草稿要求填写封面 thumb_media_id。
                </p>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {editorMode === 'md' && editorTarget && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/45 font-mono text-[11px] tracking-wide text-paper">
              正在加载编辑器…
            </div>
          }
        >
          <BlogEditorDrawer
            articleId={editorTarget}
            open
            onClose={() => setEditorTarget(null)}
            onSaved={() => void load(false)}
          />
        </Suspense>
      )}

      <AdminModal
        open={(creating || editing !== null) && editorMode === 'json'}
        onClose={() => {
          if (saving) return
          setCreating(false)
          setEditing(null)
        }}
        title={editing ? '编辑文章' : '新建文章'}
        desc={editing ? `最后更新 ${editing.date} · 保存走乐观锁` : '创建后可继续编辑；状态遵循服务端状态机'}
        width="max-w-2xl"
        footer={
          <>
            <AButton
              disabled={saving}
              onClick={() => {
                setCreating(false)
                setEditing(null)
              }}
            >
              取消
            </AButton>
            <AButton
              variant="primary"
              disabled={saving || !real}
              title={real ? '' : '未配置服务端：不能保存'}
              onClick={() => void saveArticle()}
              icon={saving ? <Loader2 size={12} className="animate-spin" /> : undefined}
            >
              {saving ? '保存中…' : draft.status === '已发布' ? '保存并发布' : '保存'}
            </AButton>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
          <Field label="标题">
            <Input
              autoFocus
              value={draft.title}
              disabled={saving}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="例如：把 RAG 评测做成流水线"
            />
          </Field>
          <Field label="状态">
            <Select value={draft.status} disabled={saving} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>
              {statusOptions.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
          <Field label="分类" className="sm:col-span-2">
            <Select value={draft.category} disabled={saving} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
              {['RAG 工程化', 'Agent 评测', '工程手记'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          <Field label="摘要" className="sm:col-span-2">
            <Textarea
              value={draft.abstract}
              disabled={saving}
              onChange={(e) => setDraft({ ...draft, abstract: e.target.value })}
              rows={2}
              placeholder="一两句话说明这篇在讲什么"
            />
          </Field>
          <Field label="标签" hint="逗号 / 顿号分隔；发布前必填" className="sm:col-span-2">
            <Input
              value={draft.tagsText}
              disabled={saving}
              onChange={(e) => setDraft({ ...draft, tagsText: e.target.value })}
              placeholder="RAG、Agent、评测"
            />
          </Field>
          <Field
            label="正文（结构化 JSON）"
            hint="前台文章正文为 Section[]：每项 { id, title, lead?, subs: [{ id, title, blocks: [{ t, v, … }] }] }。直接编辑 JSON，保存时校验并写入服务端 /api/content/articles/:id"
            className="sm:col-span-2"
          >
            <Textarea
              value={draft.sectionsText}
              disabled={saving || !real}
              onChange={(e) => setDraft({ ...draft, sectionsText: e.target.value })}
              rows={8}
              spellCheck={false}
              placeholder='[{ "id": "s1", "title": "章节标题", "subs": [{ "id": "s1-1", "title": "小节", "blocks": [{ "t": "p", "v": "正文段落" }] }] }]'
              className="font-mono text-[11px] leading-relaxed"
            />
          </Field>
          {formError && (
            <p role="alert" className="text-[11px] text-admin-danger sm:col-span-2">
              {formError}
            </p>
          )}
        </div>
      </AdminModal>

      <AdminModal
        open={projectOpen}
        onClose={() => {
          if (saving) return
          setProjectOpen(false)
          setEditingProject(null)
        }}
        title={editingProject ? '编辑项目' : '新建项目'}
        desc="保存后写入 /api/content/projects，并重新拉取列表确认"
        footer={
          <>
            <AButton
              disabled={saving}
              onClick={() => {
                setProjectOpen(false)
                setEditingProject(null)
              }}
            >
              取消
            </AButton>
            <AButton
              variant="primary"
              disabled={saving || !real}
              title={real ? '' : '未配置服务端：不能保存'}
              onClick={() => void saveProject()}
              icon={saving ? <Loader2 size={12} className="animate-spin" /> : undefined}
            >
              {saving ? '保存中…' : '保存'}
            </AButton>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
          <Field label="项目标题">
            <Input
              autoFocus
              value={projectDraft.title}
              disabled={saving}
              onChange={(e) => setProjectDraft({ ...projectDraft, title: e.target.value })}
              placeholder="例如：Agent 评测中台"
            />
          </Field>
          <Field label="状态">
            <Select value={projectDraft.status} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, status: e.target.value })}>
              {projectStatusOptions.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
          <Field label="英文名">
            <Input value={projectDraft.en} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, en: e.target.value })} placeholder="EVAL LAB" />
          </Field>
          <Field label="角色">
            <Input value={projectDraft.role} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, role: e.target.value })} placeholder="AI 全栈开发" />
          </Field>
          <Field label="周期">
            <Input value={projectDraft.period} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, period: e.target.value })} placeholder="2026.01 — 至今" />
          </Field>
          <Field label="分类">
            <Input value={projectDraft.category} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, category: e.target.value })} placeholder="AI 全栈 / Agent 开发 / 开源" />
          </Field>
          <Field label="奖项 / 背书" className="sm:col-span-2">
            <Input value={projectDraft.award} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, award: e.target.value })} placeholder="黑客松决赛第一名 · 最佳商业价值奖" />
          </Field>
          <Field label="项目简介" className="sm:col-span-2">
            <Textarea value={projectDraft.summary} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, summary: e.target.value })} rows={3} placeholder="一句话说明项目解决的问题与核心闭环" />
          </Field>
          <Field label="技术栈" hint="逗号 / 顿号分隔">
            <Input value={projectDraft.stackText} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, stackText: e.target.value })} placeholder="React、FastAPI、LangGraph" />
          </Field>
          <Field label="标签" hint="发布必填，逗号 / 顿号分隔">
            <Input value={projectDraft.tagsText} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, tagsText: e.target.value })} placeholder="RAG、评测、商业化" />
          </Field>
          <Field label="项目亮点" hint="每行：标题|内容" className="sm:col-span-2">
            <Textarea value={projectDraft.bulletsText} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, bulletsText: e.target.value })} rows={4} placeholder={'指标体系|预置 3 类场景模板…\\n付费闭环|会员订阅 + 积分…'} className="text-[11px]" />
          </Field>
          <Field label="量化指标" hint="每行：指标|数值" className="sm:col-span-2">
            <Textarea value={projectDraft.metricsText} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, metricsText: e.target.value })} rows={3} placeholder={'内置指标|22\\nREST 接口|16'} className="text-[11px]" />
          </Field>
          <Field label="封面地址">
            <Input value={projectDraft.cover} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, cover: e.target.value })} placeholder="/images/项目/xxx.png" />
          </Field>
          <Field label="Demo 地址">
            <Input value={projectDraft.demo} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, demo: e.target.value })} placeholder="https://…" />
          </Field>
          <Field label="GitHub 地址" className="sm:col-span-2">
            <Input value={projectDraft.github} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, github: e.target.value })} placeholder="https://github.com/…" />
          </Field>
          <Field label="主题色">
            <Input value={projectDraft.accent} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, accent: e.target.value })} placeholder="rgb(var(--c-coral))" />
          </Field>
          <Field label="封面图形">
            <Select value={projectDraft.motif} disabled={saving} onChange={(e) => setProjectDraft({ ...projectDraft, motif: e.target.value })}>
              {['grid', 'orbit', 'wave', 'bars', 'stack', 'rings'].map((m) => <option key={m}>{m}</option>)}
            </Select>
          </Field>
          <div className="flex items-center justify-between rounded-lg border border-ink/15 px-3 py-2.5 sm:col-span-2">
            <span className="text-[11.5px]">首页推荐</span>
            <Toggle on={projectDraft.featured} label="首页推荐" onChange={(v) => setProjectDraft({ ...projectDraft, featured: v })} />
          </div>
          {formError && (
            <p role="alert" className="text-[11px] text-admin-danger sm:col-span-2">
              {formError}
            </p>
          )}
        </div>
      </AdminModal>
      <AdminModal
        open={editingMoment !== null}
        onClose={() => {
          if (saving) return
          setEditingMoment(null)
        }}
        title="编辑动态"
        desc="保存后重新拉取列表确认；状态与置顶请在列表中操作"
        width="max-w-xl"
        footer={
          <>
            <AButton disabled={saving} onClick={() => setEditingMoment(null)}>
              取消
            </AButton>
            <AButton
              variant="primary"
              disabled={saving || !real}
              title={real ? '' : '未配置服务端：不能保存'}
              onClick={() => void saveMoment()}
              icon={saving ? <Loader2 size={12} className="animate-spin" /> : undefined}
            >
              {saving ? '保存中…' : '保存'}
            </AButton>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="内容">
            <Textarea
              autoFocus
              value={momentDraft.text}
              disabled={saving}
              onChange={(e) => setMomentDraft({ ...momentDraft, text: e.target.value })}
              rows={4}
            />
          </Field>
          <Field label="配图链接（每行一个）">
            <Textarea
              value={editImages}
              disabled={saving}
              onChange={(e) => setEditImages(e.target.value)}
              rows={2}
              placeholder="https://…/cover.jpg 或 /image/xx.jpg"
              className="text-[11px]"
            />
          </Field>
          <Field label="视频链接（每行一个）">
            <Textarea
              value={editVideos}
              disabled={saving}
              onChange={(e) => setEditVideos(e.target.value)}
              rows={2}
              placeholder="mp4 直链或视频页地址"
              className="text-[11px]"
            />
          </Field>
          <Field label="视频封面（可选）">
            <Input value={editPoster} disabled={saving} onChange={(e) => setEditPoster(e.target.value)} placeholder="/image/cover.jpg" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="发布位置">
              <Input value={momentDraft.place} disabled={saving} onChange={(e) => setMomentDraft({ ...momentDraft, place: e.target.value })} placeholder="西安 · 实验室" />
            </Field>
            <Field label="标签">
              <Input value={momentDraft.tag} disabled={saving} onChange={(e) => setMomentDraft({ ...momentDraft, tag: e.target.value })} placeholder="生活" />
            </Field>
            <Field label="可见性">
              <Select value={momentDraft.visibility} disabled={saving} onChange={(e) => setMomentDraft({ ...momentDraft, visibility: e.target.value })}>
                <option>公开</option>
                <option>仅自己</option>
              </Select>
            </Field>
          </div>
          {formError && (
            <p role="alert" className="text-[11px] text-admin-danger">
              {formError}
            </p>
          )}
        </div>
      </AdminModal>

      {/* 文章封面：与标题对应的真实封面，上传后立即公开可见；移除后前台回落 Plate 图案 */}
      <AdminModal
        open={Boolean(coverTarget)}
        onClose={() => setCoverTarget(null)}
        title="文章封面"
        desc={coverTarget ? `《${coverTarget.title}》 · 建议比例 16:9，列表卡片与阅读页头图共用` : undefined}
        footer={
          <>
            <AButton onClick={() => setCoverTarget(null)}>取消</AButton>
            <AButton variant="primary" disabled={coverSaving || !real} onClick={() => void saveCover()}>
              {coverSaving ? '保存中…' : '保存封面'}
            </AButton>
          </>
        }
      >
        <MediaPicker
          value={coverDraft}
          onChange={setCoverDraft}
          label="上传封面图"
          hint="支持 PNG / JPG / WebP / AVIF，超过 1MB 会自动压缩；也可以直接粘贴站内路径（如 /images/learn/xxx.webp）或外链。"
          onError={(m) => show(m)}
        />
        <div className="mt-3 rounded-xl border border-ink/12 bg-paper p-3">
          <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-admin-muted">前台效果预览</p>
          <div className="mt-2 overflow-hidden rounded-lg border border-ink/15">
            <div className="relative aspect-[16/7] bg-sand">
              {coverDraft ? (
                <img src={coverDraft.startsWith('/api/') ? apiUrl(coverDraft) : coverDraft} alt="" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <div className="absolute inset-0 grid place-items-center text-[11px] text-admin-muted">未设置封面 · 前台显示默认图案</div>
              )}
            </div>
            <div className="bg-cream p-2.5">
              <p className="truncate text-[12px] font-bold">{coverTarget?.title}</p>
            </div>
          </div>
        </div>
      </AdminModal>
      <ConfirmDialog
        open={Boolean(confirmState)}
        title="确认删除"
        description="服务端会标记为「已下线」，可通过状态筛选重新发布。"
        impact={confirmState ? `将删除「${confirmState.title}」。` : undefined}
        confirmText="删除"
        danger
        onConfirm={() => {
          const fn = confirmState?.onConfirm
          setConfirmState(null)
          void fn?.()
        }}
        onClose={() => setConfirmState(null)}
      />
    </div>
  )
}

/** 预览里的单个媒体缩略图：链接非法或加载失败直接显示占位，不出现破图 */
function PreviewThumb({ item }: { item: MediaItem }) {
  const [failed, setFailed] = useState(false)
  const src = item.kind === 'video' ? item.poster ?? '' : item.label
  if (!isMediaUrl(src) || failed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-0.5 bg-lime/15 text-admin-muted">
        {item.kind === 'video' ? <Play size={12} /> : <ImagePlus size={12} />}
        <span className="font-mono text-[8px]">{item.kind === 'video' ? '视频' : '图片'}</span>
      </div>
    )
  }
  return (
    <div className="relative h-full w-full">
      <img src={src} alt="" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      {item.kind === 'video' && (
        <span className="absolute inset-0 flex items-center justify-center bg-ink/25 text-paper">
          <Play size={14} fill="currentColor" />
        </span>
      )}
    </div>
  )
}

/** 发布前的轻量预览：与前台动态同构，位置 / 标签 / 图文视频都能在发布前确认 */
function ComposePreview({ text, tag, place, media }: { text: string; tag: string; place: string; media: MediaItem[] }) {
  return (
    <div className="mt-3 rounded-xl border border-dashed border-ink/20 bg-paper/60 p-3">
      <p className="font-mono text-[9px] tracking-[0.14em] text-admin-muted">前台预览 / PREVIEW</p>
      <div className="mt-2 rounded-xl border border-ink/12 bg-cream p-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-ink/20 bg-lime/40 text-[10px] font-bold">魏</div>
          <div className="min-w-0 leading-tight">
            <p className="text-[10.5px] font-bold">晓叶</p>
            <p className="flex items-center gap-1 font-mono text-[8.5px] text-admin-muted">
              {today()}
              {place.trim() && (
                <>
                  <MapPin size={8} /> {place.trim()}
                </>
              )}
            </p>
          </div>
          <span className="ml-auto shrink-0 rounded-full border border-ink/15 px-1.5 py-0.5 font-mono text-[8.5px] text-admin-muted">{tag.trim() || '生活'}</span>
        </div>
        <p className="mt-2 whitespace-pre-line text-[10.5px] leading-relaxed text-admin-ink/80">
          {text.trim() || <span className="text-admin-muted">（还没有内容）</span>}
        </p>
        {media.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {media.map((item, i) => (
              <div key={`${item.label}-${i}`} className="h-14 w-20 overflow-hidden rounded-lg border border-ink/12">
                <PreviewThumb item={item} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
