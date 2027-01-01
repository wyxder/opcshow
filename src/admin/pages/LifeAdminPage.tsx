import { ArrowUpCircle, Camera, Eye, EyeOff, Heart, Loader2, Music2, Pencil, Plus, Radio, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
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
  SearchBox,
  Select,
  Status,
  TableHead,
  Tabs,
  Textarea,
} from '@/admin/ui'
import { ConfirmDialog } from '@/admin/components/ConfirmDialog'
import { MediaPicker, parseUrlList, toUrlListText } from '@/admin/components/MediaPicker'
import { STATUS_LABELS, contents, type ContentDomain } from '@/services/content'
import { apiUrl, serverConfig } from '@/services/config'
import { apiJson, apiJsonSafe } from '@/services/http'
import { BRAND_TOKENS, type BrandKey } from '@/data/me'
import { cn, newId } from '@/lib/utils'

/**
 * 「生活频道」后台：旅拍相册 / 音乐盒 / 恋爱记录 / 自媒体矩阵。
 *
 * 四个前台页面此前只有静态数据，这里把它们接到同一套 content API：
 * 列表（含草稿 / 已下线）→ 新建 / 编辑（可上传封面、照片、音频）→ 发布 / 下架 → 删除（软删除）。
 * 恋爱记录与自媒体矩阵还各有一份「页面设置」（倒计时 / 统计卡 / 内容系列），走 /api/content/:domain/meta。
 */

type Tab = 'trips' | 'tracks' | 'love' | 'media'
type Row = Record<string, unknown> & { id: string; version?: number; status?: string }

const TAB_META: Record<Tab, { label: string; domain: ContentDomain; title: string; desc: string; href: string; icon: typeof Camera }> = {
  trips: { label: '旅拍相册', domain: 'trips', title: '地图上的城市', desc: '每座城市一张主图 + 相册，前台地图与旅拍墙同步更新', href: '/life/travel', icon: Camera },
  tracks: { label: '音乐盒', domain: 'tracks', title: '写代码时在听什么', desc: '上传真实音频后前台可试听；未上传的曲目显示「试听暂缺」', href: '/life/music', icon: Music2 },
  love: { label: '恋爱记录', domain: 'love', title: '恋爱记录', desc: '时间线上的每一条记录，以及页面顶部的倒计时与统计卡', href: '/life/love', icon: Heart },
  media: { label: '自媒体矩阵', domain: 'media', title: '自媒体矩阵', desc: '各平台数据、主页链接与头像，以及页面上的「内容系列」', href: '/me/media', icon: Radio },
}

const COLOR_OPTIONS = [
  { value: 'rgb(var(--c-coral))', label: '珊瑚' },
  { value: 'rgb(var(--c-lime))', label: '青柠' },
  { value: 'rgb(var(--c-sky))', label: '天蓝' },
  { value: 'rgb(var(--c-grape))', label: '葡萄' },
  { value: 'rgb(var(--c-rose))', label: '玫瑰' },
  { value: 'rgb(var(--c-blue))', label: '靛蓝' },
  { value: 'rgb(var(--c-surface-2))', label: '灰' },
]

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : v === undefined || v === null ? fallback : String(v))
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0)
const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const statusLabel = (s?: string) => (s && STATUS_LABELS[s as keyof typeof STATUS_LABELS]) || s || '草稿'
const mediaHref = (src?: string) => (src ? (src.startsWith('/api/') ? apiUrl(src) : src) : '')

/** 用浏览器解码器读取音频真实时长（秒），后台无需手工填写 */
function readAudioDuration(src: string): Promise<number | null> {
  return new Promise((resolve) => {
    const el = new Audio()
    const done = (v: number | null) => {
      el.removeAttribute('src')
      el.load()
      resolve(v)
    }
    el.preload = 'metadata'
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) ? Math.round(el.duration) : null)
    el.onerror = () => done(null)
    el.src = mediaHref(src)
  })
}

/* ---------------------------------- 列表壳 ---------------------------------- */

function RecordTable({
  cols,
  template,
  rows,
  loading,
  error,
  onRetry,
  render,
}: {
  cols: string[]
  template: string
  rows: Row[]
  loading?: boolean
  error?: string
  onRetry?: () => void
  render: (row: Row, col: string) => ReactNode
}) {
  return (
    <LoadState loading={loading} error={error} onRetry={onRetry} label="正在加载…">
      <div className="overflow-x-auto no-scrollbar">
        <div className="admin-zebra min-w-[860px]">
          <TableHead cols={cols} template={template} />
          {rows.map((row) => (
            <div key={row.id} className="grid items-center gap-3 border-b border-ink/10 px-4 py-2.5 text-[11.5px] last:border-0 hover:bg-lime/20" style={{ gridTemplateColumns: template }}>
              {cols.map((col) => (
                <div key={col} className={cn('min-w-0', col === '操作' && 'flex items-center justify-end gap-1')}>
                  {render(row, col)}
                </div>
              ))}
            </div>
          ))}
          {!rows.length && <EmptyState title="这里还空着" desc="点右上角「新建」添加第一条，保存并发布后前台立即生效" />}
        </div>
      </div>
    </LoadState>
  )
}

function Thumb({ src, alt }: { src?: string; alt: string }) {
  const href = mediaHref(src)
  return (
    <span className="block h-10 w-14 shrink-0 overflow-hidden rounded-md border-1.5 border-ink/20 bg-paper">
      {href ? <img src={href} alt={alt} className="h-full w-full object-cover" loading="lazy" /> : null}
    </span>
  )
}

function RowActions({
  row,
  disabled,
  busy,
  onEdit,
  onToggle,
  onRemove,
}: {
  row: Row
  disabled: boolean
  busy: boolean
  onEdit: () => void
  onToggle: () => void
  onRemove: () => void
}) {
  const published = row.status === 'published'
  return (
    <>

      <IconButton label={published ? '下架' : '发布'} disabled={disabled || busy} onClick={onToggle}>
        {published ? <EyeOff size={12} /> : <ArrowUpCircle size={12} />}
      </IconButton>
      <IconButton label="编辑" disabled={disabled || busy} onClick={onEdit}>
        <Pencil size={12} />
      </IconButton>
      <IconButton label="删除" disabled={disabled || busy} className="hover:border-coral/60 hover:text-admin-danger" onClick={onRemove}>
        <Trash2 size={12} />
      </IconButton>
    </>
  )
}

/* ---------------------------------- 页面 ---------------------------------- */

export default function LifeAdminPage({ tab, setTab, show }: { tab: Tab; setTab: (t: string) => void; show: (m: string) => void }) {
  const real = serverConfig.enabled
  const meta = TAB_META[tab]
  const [query, setQuery] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<Row | null>(null)
  const [confirm, setConfirm] = useState<Row | null>(null)
  /** false = 新建；null = 关闭 */
  const [open, setOpen] = useState<boolean | null>(null)

  /** 各域的草稿（字段按 Tab 不同） */
  const [trip, setTrip] = useState(blankTrip())
  const [track, setTrack] = useState(blankTrack())
  const [love, setLove] = useState(blankLove())
  const [medium, setMedium] = useState(blankMedia())
  /** 页面设置（love / media） */
  const [loveMeta, setLoveMeta] = useState<{ startDate: string; partner: string; city: string; motto: string; stats: { label: string; value: string; unit: string }[] }>(blankLoveMeta())
  const [mediaSeries, setMediaSeries] = useState<{ name: string; count: number; note: string; color: string }[]>([])
  const [metaSaving, setMetaSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await contents.listAdmin(meta.domain)
      setRows(data as unknown as Row[])
    } catch (err) {
      setError(`读取失败：${(err as Error).message}`)
    } finally {
      setLoading(false)
    }
  }, [meta.domain])

  /** 页面设置：love / media 的 meta 单独读取；其它 Tab 跳过 */
  const loadMeta = useCallback(async () => {
    if (tab !== 'love' && tab !== 'media') return
    try {
      const data = await apiJsonSafe<Record<string, unknown>>(`/api/content/${tab}/meta`)
      if (!data) return
      if (tab === 'love') {
        setLoveMeta({
          startDate: str(data.startDate, '2023-05-20'),
          partner: str(data.partner, '待寻找'),
          city: str(data.city, '西安 · 重庆'),
          motto: str(data.motto, '一个人也很好，一个人也在认真生活。'),
          stats: Array.isArray(data.stats) && data.stats.length ? (data.stats as { label: string; value: string; unit: string }[]) : blankLoveMeta().stats,
        })
      } else {
        const series = Array.isArray(data.series) ? (data.series as typeof mediaSeries) : []
        setMediaSeries(series.length ? series : fallbackSeries())
      }
    } catch {
      /* meta 读取失败不影响列表，保存时会重新写入 */
    }
  }, [tab])

  useEffect(() => {
    void load()
    void loadMeta()
    setOpen(null)
    setEditing(null)
    setQuery('')
  }, [load, loadMeta])

  const run = async (key: string, task: () => Promise<unknown>, ok: string, fail: string) => {
    if (!real) return show('未配置服务端，写操作不可用')
    if (busy) return
    setBusy(key)
    try {
      await task()
      await load()
      show(ok)
    } catch (err) {
      show(`${fail}：${(err as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  const toggle = (row: Row) =>
    run(`${row.id}-status`, () => contents.setStatus(meta.domain, row.id, row.status === 'published' ? 'hidden' : 'published'), row.status === 'published' ? '已下架' : '已发布', '状态变更失败')

  const remove = (row: Row) =>
    run(`${row.id}-remove`, () => contents.remove(meta.domain, row.id), '已删除（可在「已下线」中恢复）', '删除失败')

  const startEdit = (row: Row | null) => {
    setEditing(row)
    if (tab === 'trips') {
      setTrip(
        row
          ? {
              city: str(row.city), spot: str(row.spot), lon: num(row.lon), lat: num(row.lat), date: str(row.date), days: num(row.days) || 1,
              companion: str(row.companion), note: str(row.note), tag: str(row.tag), color: str(row.color, COLOR_OPTIONS[0].value),
              size: (['lg', 'md', 'sm'].includes(str(row.size)) ? str(row.size) : 'md') as 'lg' | 'md' | 'sm',
              cover: str(row.cover), photosText: toUrlListText(strArr(row.photos)),
            }
          : blankTrip(),
      )
    } else if (tab === 'tracks') {
      setTrack(
        row
          ? {
              title: str(row.title), artist: str(row.artist), album: str(row.album), duration: num(row.duration) || 180, mood: str(row.mood),
              color: str(row.color, COLOR_OPTIONS[0].value), lyricText: strArr(row.lyric).join('\n'), cover: str(row.cover), src: str(row.src),
            }
          : blankTrack(),
      )
    } else if (tab === 'love') {
      setLove(
        row
          ? {
              date: str(row.date), title: str(row.title), desc: str(row.desc), type: str(row.type, '日常'), place: str(row.place),
              color: str(row.color, COLOR_OPTIONS[0].value), icon: str(row.icon, 'heart'), cover: str(row.cover),
            }
          : blankLove(),
      )
    } else {
      setMedium(
        row
          ? {
              name: str(row.name), handle: str(row.handle), followers: str(row.followers), posts: num(row.posts), focus: str(row.focus),
              brand: (str(row.brand) in BRAND_TOKENS ? str(row.brand) : 'xhs') as BrandKey, growth: str(row.growth), note: str(row.note),
              url: str(row.url), cover: str(row.cover),
            }
          : blankMedia(),
      )
    }
    setOpen(!row)
  }

  const buildPayload = (): Record<string, unknown> | null => {
    if (tab === 'trips') {
      if (!trip.city.trim() || !trip.spot.trim()) {
        show('请填写城市与地点')
        return null
      }
      return {
        city: trip.city.trim(), spot: trip.spot.trim(), lon: trip.lon, lat: trip.lat, date: trip.date, days: trip.days,
        companion: trip.companion.trim(), note: trip.note.trim(), tag: trip.tag.trim(), color: trip.color, size: trip.size,
        cover: trip.cover, photos: parseUrlList(trip.photosText),
      }
    }
    if (tab === 'tracks') {
      const lyric = track.lyricText.split('\n').map((s) => s.trim()).filter(Boolean)
      if (!track.title.trim()) {
        show('请填写曲目名称')
        return null
      }
      return {
        title: track.title.trim(), artist: track.artist.trim(), album: track.album.trim(), duration: track.duration || 1, mood: track.mood.trim(),
        color: track.color, lyric: lyric.length ? lyric : [''], bars: Array.from({ length: 12 }, (_, i) => 30 + ((i * 37) % 45)),
        cover: track.cover, src: track.src,
      }
    }
    if (tab === 'love') {
      if (!love.title.trim() || !love.date) {
        show('请填写标题与日期')
        return null
      }
      return {
        date: love.date, title: love.title.trim(), desc: love.desc.trim(), type: love.type, place: love.place.trim(),
        color: love.color, icon: love.icon, cover: love.cover,
      }
    }
    if (!medium.name.trim() || !medium.handle.trim()) {
      show('请填写平台名称与账号')
      return null
    }
    return {
      name: medium.name.trim(), handle: medium.handle.trim(), followers: medium.followers.trim() || '0', posts: medium.posts, focus: medium.focus.trim(),
      brand: medium.brand, color: BRAND_TOKENS[medium.brand], growth: medium.growth.trim(), note: medium.note.trim(),
      url: /^https?:\/\//.test(medium.url.trim()) ? medium.url.trim() : null, cover: medium.cover,
    }
  }

  const save = async () => {
    const payload = buildPayload()
    if (!payload) return
    if (!real) return show('未配置服务端，写操作不可用')
    setSaving(true)
    try {
      if (editing) await contents.upsert(meta.domain, editing.id, payload, editing.version)
      else await contents.create(meta.domain, newId(meta.domain), { ...payload, status: 'published' })
      show(editing ? '已保存' : '已新建并发布')
      setOpen(null)
      await load()
    } catch (err) {
      show(`保存失败：${(err as Error).message}`)
    } finally {
      setSaving(false)
    }
  }

  const saveMeta = async () => {
    if (!real) return show('未配置服务端，写操作不可用')
    setMetaSaving(true)
    try {
      const body = tab === 'love' ? loveMeta : { series: mediaSeries }
      await apiJson(`/api/content/${tab}/meta`, { method: 'PUT', body: JSON.stringify(body) })
      show('页面设置已保存')
    } catch (err) {
      show(`页面设置保存失败：${(err as Error).message}`)
    } finally {
      setMetaSaving(false)
    }
  }

  const filtered = useMemo(() => {
    const key = query.trim().toLowerCase()
    if (!key) return rows
    return rows.filter((r) => JSON.stringify(r).toLowerCase().includes(key))
  }, [rows, query])

  const nameOf = (r: Row) => str(r.city ?? r.title ?? r.name, '未命名')
  const publishedCount = rows.filter((r) => r.status === 'published').length

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <SearchBox value={query} onChange={setQuery} placeholder="搜索…" />
      <AButton variant="dark" icon={<Plus size={13} />} disabled={!real} onClick={() => startEdit(null)}>
        新建
      </AButton>
      <Link to={meta.href} className="inline-flex items-center gap-1 rounded-full border-1.5 border-ink/20 px-3 py-1.5 text-[11.5px] text-ink/70 transition hover:border-ink hover:text-ink">
        <Eye size={12} /> 查看前台
      </Link>
    </div>
  )

  /* -------------------------------- 编辑弹窗 -------------------------------- */

  const editor = (
    <AdminModal
      open={open !== null}
      onClose={() => setOpen(null)}
      title={editing ? `编辑 · ${nameOf(editing)}` : `新建${meta.label}`}
      desc={meta.desc}
      width="max-w-2xl"
      footer={
        <>
          <AButton onClick={() => setOpen(null)}>取消</AButton>
          <AButton variant="primary" disabled={saving || !real} onClick={() => void save()}>
            {saving ? '保存中…' : editing ? '保存更改' : '保存并发布'}
          </AButton>
        </>
      }
    >
      {tab === 'trips' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="城市 *">
            <Input value={trip.city} onChange={(e) => setTrip({ ...trip, city: e.target.value })} placeholder="西安" />
          </Field>
          <Field label="地点 *">
            <Input value={trip.spot} onChange={(e) => setTrip({ ...trip, spot: e.target.value })} placeholder="大雁塔 · 大唐不夜城" />
          </Field>
          <Field label="经度" hint="地图落点，中国境内约 73 – 135">
            <Input type="number" step="0.01" value={trip.lon} onChange={(e) => setTrip({ ...trip, lon: Number(e.target.value) })} />
          </Field>
          <Field label="纬度" hint="中国境内约 16 – 54">
            <Input type="number" step="0.01" value={trip.lat} onChange={(e) => setTrip({ ...trip, lat: Number(e.target.value) })} />
          </Field>
          <Field label="日期">
            <Input type="date" value={trip.date} onChange={(e) => setTrip({ ...trip, date: e.target.value })} />
          </Field>
          <Field label="天数">
            <Input type="number" min={1} value={trip.days} onChange={(e) => setTrip({ ...trip, days: Math.max(1, Number(e.target.value)) })} />
          </Field>
          <Field label="同行">
            <Input value={trip.companion} onChange={(e) => setTrip({ ...trip, companion: e.target.value })} placeholder="自己 / 队友 / 家人" />
          </Field>
          <Field label="标签">
            <Input value={trip.tag} onChange={(e) => setTrip({ ...trip, tag: e.target.value })} placeholder="城市漫游 / 黑客松 / 家乡" />
          </Field>
          <Field label="颜色">
            <Select value={trip.color} onChange={(e) => setTrip({ ...trip, color: e.target.value })}>
              {COLOR_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="地图点大小">
            <Select value={trip.size} onChange={(e) => setTrip({ ...trip, size: e.target.value as 'lg' | 'md' | 'sm' })}>
              <option value="lg">大</option>
              <option value="md">中</option>
              <option value="sm">小</option>
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="一句话备注">
              <Textarea value={trip.note} onChange={(e) => setTrip({ ...trip, note: e.target.value })} placeholder="这趟旅行最难忘的一件事" />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="主图（旅拍墙卡片）">
              <MediaPicker value={trip.cover} onChange={(v) => setTrip({ ...trip, cover: v })} label="上传主图" hint="建议 4:3，显示在旅拍墙、地图详情卡与放大弹窗" onError={show} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="相册照片" hint="每行一个地址；上传主图后可把同一城市的其他照片地址贴在这里，放大弹窗内可左右切换">
              <Textarea value={trip.photosText} onChange={(e) => setTrip({ ...trip, photosText: e.target.value })} placeholder={'/images/travel/t1-1.webp\n/images/travel/t1-2.webp'} />
            </Field>
          </div>
        </div>
      )}

      {tab === 'tracks' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="曲目名称 *">
            <Input value={track.title} onChange={(e) => setTrack({ ...track, title: e.target.value })} />
          </Field>
          <Field label="歌手">
            <Input value={track.artist} onChange={(e) => setTrack({ ...track, artist: e.target.value })} />
          </Field>
          <Field label="专辑">
            <Input value={track.album} onChange={(e) => setTrack({ ...track, album: e.target.value })} />
          </Field>
          <Field label="时长（秒）" hint="上传音频后自动读取，也可手动修改">
            <Input type="number" min={1} value={track.duration} onChange={(e) => setTrack({ ...track, duration: Math.max(1, Number(e.target.value)) })} />
          </Field>
          <Field label="心情 / 场景">
            <Input value={track.mood} onChange={(e) => setTrack({ ...track, mood: e.target.value })} placeholder="写代码时的背景" />
          </Field>
          <Field label="颜色">
            <Select value={track.color} onChange={(e) => setTrack({ ...track, color: e.target.value })}>
              {COLOR_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="歌词" hint="每行一句，播放时按进度滚动高亮">
              <Textarea value={track.lyricText} onChange={(e) => setTrack({ ...track, lyricText: e.target.value })} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="唱片封面">
              <MediaPicker value={track.cover} onChange={(v) => setTrack({ ...track, cover: v })} label="上传封面" hint="建议正方形 1:1；没有封面时显示默认唱片图案" onError={show} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="音频文件">
              <MediaPicker
                kind="audio"
                value={track.src}
                onChange={(v) => {
                  setTrack((t) => ({ ...t, src: v }))
                  if (v) void readAudioDuration(v).then((d) => d && setTrack((t) => ({ ...t, duration: d })))
                }}
                label="上传音频"
                hint="支持 MP3 / WAV / M4A / OGG / FLAC，上传后对访客公开可试听；移除后前台显示「试听暂缺」"
                onError={show}
              />
            </Field>
          </div>
        </div>
      )}

      {tab === 'love' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="日期 *">
            <Input type="date" value={love.date} onChange={(e) => setLove({ ...love, date: e.target.value })} />
          </Field>
          <Field label="类型">
            <Select value={love.type} onChange={(e) => setLove({ ...love, type: e.target.value })}>
              {['日常', '旅行', '惊喜', '成长'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="标题 *">
              <Input value={love.title} onChange={(e) => setLove({ ...love, title: e.target.value })} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="描述">
              <Textarea value={love.desc} onChange={(e) => setLove({ ...love, desc: e.target.value })} />
            </Field>
          </div>
          <Field label="地点">
            <Input value={love.place} onChange={(e) => setLove({ ...love, place: e.target.value })} placeholder="西安 · 未央" />
          </Field>
          <Field label="图标">
            <Select value={love.icon} onChange={(e) => setLove({ ...love, icon: e.target.value })}>
              {[['heart', '爱心'], ['coffee', '咖啡'], ['plane', '飞机'], ['gift', '礼物'], ['sun', '太阳'], ['music', '音乐']].map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </Select>
          </Field>
          <Field label="颜色">
            <Select value={love.color} onChange={(e) => setLove({ ...love, color: e.target.value })}>
              {COLOR_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="封面">
              <MediaPicker value={love.cover} onChange={(v) => setLove({ ...love, cover: v })} label="上传封面" hint="建议 4:3 或 3:4；加载失败时前台回落同色系图形" onError={show} />
            </Field>
          </div>
        </div>
      )}

      {tab === 'media' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="平台名称 *">
            <Input value={medium.name} onChange={(e) => setMedium({ ...medium, name: e.target.value })} placeholder="小红书" />
          </Field>
          <Field label="账号 / 昵称 *">
            <Input value={medium.handle} onChange={(e) => setMedium({ ...medium, handle: e.target.value })} placeholder="@晓叶的实验室" />
          </Field>
          <Field label="粉丝数" hint="支持 2.3w / 6,200 这类写法">
            <Input value={medium.followers} onChange={(e) => setMedium({ ...medium, followers: e.target.value })} />
          </Field>
          <Field label="内容条数">
            <Input type="number" min={0} value={medium.posts} onChange={(e) => setMedium({ ...medium, posts: Math.max(0, Number(e.target.value)) })} />
          </Field>
          <Field label="内容定位">
            <Input value={medium.focus} onChange={(e) => setMedium({ ...medium, focus: e.target.value })} placeholder="AI 工具 / 教程图文" />
          </Field>
          <Field label="增长" hint="显示在卡片右上角">
            <Input value={medium.growth} onChange={(e) => setMedium({ ...medium, growth: e.target.value })} placeholder="+38% / 90d" />
          </Field>
          <Field label="平台图标">
            <Select value={medium.brand} onChange={(e) => setMedium({ ...medium, brand: e.target.value as BrandKey })}>
              {[['xhs', '小红书'], ['bili', 'B 站'], ['douyin', '抖音'], ['wechat', '公众号'], ['github', 'GitHub'], ['zhihu', '知乎']].map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </Select>
          </Field>
          <Field label="主页链接" hint="留空则卡片不可点击，只做站内展示">
            <Input value={medium.url} onChange={(e) => setMedium({ ...medium, url: e.target.value })} placeholder="https://…" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="备注">
              <Textarea value={medium.note} onChange={(e) => setMedium({ ...medium, note: e.target.value })} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="头像 / 封面图">
              <MediaPicker value={medium.cover} onChange={(v) => setMedium({ ...medium, cover: v })} label="上传图片" hint="上传后作为卡片头图通栏显示；不上传时保持纯卡片 + 平台图标" onError={show} />
            </Field>
          </div>
        </div>
      )}
    </AdminModal>
  )

  /* -------------------------------- 列表列定义 -------------------------------- */

  const columns: Record<Tab, { cols: string[]; template: string; render: (r: Row, col: string) => ReactNode }> = {
    trips: {
      cols: ['主图', '城市', '地点', '日期', '标签', '状态', '操作'],
      template: '72px 96px minmax(0,1fr) 92px 110px 84px 130px',
      render: (r, col) =>
        col === '主图' ? <Thumb src={str(r.cover)} alt={str(r.city)} /> : col === '城市' ? <span className="font-medium">{str(r.city)}</span> : col === '地点' ? <span className="truncate text-admin-muted">{str(r.spot)}</span> : col === '日期' ? <span className="font-mono text-[10.5px] text-admin-muted">{str(r.date)}</span> : col === '标签' ? <Badge>{str(r.tag)}</Badge> : col === '状态' ? <Status>{statusLabel(r.status)}</Status> : <RowActions row={r} disabled={!real} busy={busy !== null} onEdit={() => startEdit(r)} onToggle={() => void toggle(r)} onRemove={() => setConfirm(r)} />,
    },
    tracks: {
      cols: ['封面', '曲目', '歌手 · 专辑', '时长', '音频', '状态', '操作'],
      template: '72px minmax(0,1fr) minmax(0,1fr) 64px 80px 84px 130px',
      render: (r, col) =>
        col === '封面' ? <Thumb src={str(r.cover)} alt={str(r.title)} /> : col === '曲目' ? (
          <div className="min-w-0">
            <p className="truncate font-medium">{str(r.title)}</p>
            <p className="truncate text-[10px] text-admin-muted">{str(r.mood)}</p>
          </div>
        ) : col === '歌手 · 专辑' ? <span className="truncate text-admin-muted">{str(r.artist)} · {str(r.album)}</span> : col === '时长' ? <span className="font-mono text-[10.5px] text-admin-muted">{fmt(num(r.duration))}</span> : col === '音频' ? (
          <Badge tone={r.src ? 'teal' : 'neutral'}>{r.src ? '已接入' : '试听暂缺'}</Badge>
        ) : col === '状态' ? <Status>{statusLabel(r.status)}</Status> : <RowActions row={r} disabled={!real} busy={busy !== null} onEdit={() => startEdit(r)} onToggle={() => void toggle(r)} onRemove={() => setConfirm(r)} />,
    },
    love: {
      cols: ['封面', '标题', '类型', '地点', '日期', '状态', '操作'],
      template: '72px minmax(0,1fr) 84px 150px 92px 84px 130px',
      render: (r, col) =>
        col === '封面' ? <Thumb src={str(r.cover)} alt={str(r.title)} /> : col === '标题' ? <span className="truncate font-medium">{str(r.title)}</span> : col === '类型' ? <Badge>{str(r.type)}</Badge> : col === '地点' ? <span className="truncate text-admin-muted">{str(r.place)}</span> : col === '日期' ? <span className="font-mono text-[10.5px] text-admin-muted">{str(r.date)}</span> : col === '状态' ? <Status>{statusLabel(r.status)}</Status> : <RowActions row={r} disabled={!real} busy={busy !== null} onEdit={() => startEdit(r)} onToggle={() => void toggle(r)} onRemove={() => setConfirm(r)} />,
    },
    media: {
      cols: ['头像', '平台', '粉丝', '内容', '主页', '状态', '操作'],
      template: '72px minmax(0,1fr) 80px 64px 90px 84px 130px',
      render: (r, col) =>
        col === '头像' ? <Thumb src={str(r.cover)} alt={str(r.name)} /> : col === '平台' ? (
          <div className="min-w-0">
            <p className="truncate font-medium">{str(r.name)}</p>
            <p className="truncate text-[10px] text-admin-muted">{str(r.handle)}</p>
          </div>
        ) : col === '粉丝' ? <span className="font-mono text-[10.5px]">{str(r.followers)}</span> : col === '内容' ? <span className="font-mono text-[10.5px] text-admin-muted">{num(r.posts)}</span> : col === '主页' ? (
          <Badge tone={r.url ? 'teal' : 'neutral'}>{r.url ? '有链接' : '站内展示'}</Badge>
        ) : col === '状态' ? <Status>{statusLabel(r.status)}</Status> : <RowActions row={r} disabled={!real} busy={busy !== null} onEdit={() => startEdit(r)} onToggle={() => void toggle(r)} onRemove={() => setConfirm(r)} />,
    },
  }

  return (
    <div className="space-y-4">
      <PageTitle kicker={`LIFE CHANNEL · ${tab.toUpperCase()}`} title={meta.title} desc={meta.desc} right={toolbar} />

      {!real && (
        <div className="rounded-xl border-1.5 border-dashed border-warning/60 bg-warning/10 px-3 py-2 text-[11px] text-ink">
          演示模式：列表为本地快照，新建 / 编辑 / 发布 / 删除 / 上传均已禁用。
        </div>
      )}

      <Tabs
        items={(Object.keys(TAB_META) as Tab[]).map((k) => ({ key: k, label: TAB_META[k].label }))}
        value={tab}
        onChange={(k) => setTab(k)}
      />

      {/* 页面设置：恋爱记录（倒计时 / 统计卡）、自媒体矩阵（内容系列） */}
      {tab === 'love' && (
        <Panel kicker="PAGE SETTINGS" title="页面设置" desc="倒计时起点、等待对象与四张统计卡，保存后前台立即更新">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="倒计时起点">
              <Input type="date" value={loveMeta.startDate} onChange={(e) => setLoveMeta({ ...loveMeta, startDate: e.target.value })} />
            </Field>
            <Field label="等待的人">
              <Input value={loveMeta.partner} onChange={(e) => setLoveMeta({ ...loveMeta, partner: e.target.value })} />
            </Field>
            <Field label="城市">
              <Input value={loveMeta.city} onChange={(e) => setLoveMeta({ ...loveMeta, city: e.target.value })} />
            </Field>
            <Field label="一句话">
              <Input value={loveMeta.motto} onChange={(e) => setLoveMeta({ ...loveMeta, motto: e.target.value })} />
            </Field>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {loveMeta.stats.map((s, i) => (
              <div key={i} className="rounded-xl border border-ink/15 bg-paper p-2.5">
                <div className="flex gap-1.5">
                  <Input className="px-2 py-1 text-[11px]" value={s.label} placeholder="标签" onChange={(e) => setLoveMeta({ ...loveMeta, stats: loveMeta.stats.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                  <IconButton label="删除这张统计卡" disabled={loveMeta.stats.length <= 1} onClick={() => setLoveMeta({ ...loveMeta, stats: loveMeta.stats.filter((_, j) => j !== i) })}>
                    <Trash2 size={12} />
                  </IconButton>
                </div>
                <div className="mt-1.5 flex gap-1.5">
                  <Input className="px-2 py-1 text-[11px]" value={s.value} placeholder="数值" onChange={(e) => setLoveMeta({ ...loveMeta, stats: loveMeta.stats.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} />
                  <Input className="px-2 py-1 text-[11px]" value={s.unit} placeholder="单位" onChange={(e) => setLoveMeta({ ...loveMeta, stats: loveMeta.stats.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)) })} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <AButton size="sm" icon={<Plus size={12} />} disabled={!real} onClick={() => setLoveMeta({ ...loveMeta, stats: [...loveMeta.stats, { label: '新统计', value: '0', unit: '' }] })}>
              添加统计卡
            </AButton>
            <AButton size="sm" variant="primary" disabled={metaSaving || !real} onClick={() => void saveMeta()}>
              {metaSaving ? <Loader2 size={12} className="animate-spin" /> : null} 保存页面设置
            </AButton>
          </div>
        </Panel>
      )}

      {tab === 'media' && (
        <Panel kicker="PAGE SETTINGS" title="内容系列" desc="自媒体页右下角的系列清单，可增删改">
          <div className="space-y-2">
            {mediaSeries.map((s, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_96px_minmax(0,1.4fr)_140px_36px]">
                <Input className="px-2 py-1.5 text-[11.5px]" value={s.name} placeholder="系列名称" onChange={(e) => setMediaSeries(mediaSeries.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <Input className="px-2 py-1.5 text-[11.5px]" type="number" min={0} value={s.count} onChange={(e) => setMediaSeries(mediaSeries.map((x, j) => (j === i ? { ...x, count: Math.max(0, Number(e.target.value)) } : x)))} />
                <Input className="px-2 py-1.5 text-[11.5px]" value={s.note} placeholder="一句话说明" onChange={(e) => setMediaSeries(mediaSeries.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} />
                <Select className="px-2 py-1.5 text-[11.5px]" value={s.color} onChange={(e) => setMediaSeries(mediaSeries.map((x, j) => (j === i ? { ...x, color: e.target.value } : x)))}>
                  {COLOR_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </Select>
                <IconButton label="删除这个系列" disabled={mediaSeries.length <= 1} onClick={() => setMediaSeries(mediaSeries.filter((_, j) => j !== i))}>
                  <Trash2 size={12} />
                </IconButton>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <AButton size="sm" icon={<Plus size={12} />} disabled={!real} onClick={() => setMediaSeries([...mediaSeries, { name: '新系列', count: 0, note: '', color: COLOR_OPTIONS[0].value }])}>
              添加系列
            </AButton>
            <AButton size="sm" variant="primary" disabled={metaSaving || !real} onClick={() => void saveMeta()}>
              {metaSaving ? <Loader2 size={12} className="animate-spin" /> : null} 保存内容系列
            </AButton>
          </div>
        </Panel>
      )}

      <Panel kicker={meta.domain.toUpperCase()} title={`${meta.label}列表`} desc={`共 ${rows.length} 条 · 已发布 ${publishedCount} 条`} flush right={<Badge tone="moss">{rows.length}</Badge>}>
        <RecordTable
          cols={columns[tab].cols}
          template={columns[tab].template}
          rows={filtered}
          loading={loading}
          error={error}
          onRetry={() => void load()}
          render={columns[tab].render}
        />
      </Panel>

      {editor}

      <ConfirmDialog
        open={Boolean(confirm)}
        title="确认删除"
        description="服务端会标记为「已下线」，不会真正抹掉数据；需要时可以重新发布。"
        impact={confirm ? `将删除「${nameOf(confirm)}」。` : undefined}
        confirmText="删除"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          const row = confirm
          setConfirm(null)
          if (row) await remove(row)
        }}
      />
    </div>
  )
}

/* ---------------------------------- 草稿与工具 ---------------------------------- */

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

const blankTrip = () => ({ city: '', spot: '', lon: 108.9, lat: 34.2, date: new Date().toISOString().slice(0, 10), days: 1, companion: '自己', note: '', tag: '城市漫游', color: COLOR_OPTIONS[0].value, size: 'md' as 'lg' | 'md' | 'sm', cover: '', photosText: '' })
const blankTrack = () => ({ title: '', artist: '', album: '', duration: 180, mood: '', color: COLOR_OPTIONS[0].value, lyricText: '', cover: '', src: '' })
const blankLove = () => ({ date: new Date().toISOString().slice(0, 10), title: '', desc: '', type: '日常', place: '', color: COLOR_OPTIONS[0].value, icon: 'heart', cover: '' })
const blankMedia = () => ({ name: '', handle: '', followers: '', posts: 0, focus: '', brand: 'xhs' as BrandKey, growth: '', note: '', url: '', cover: '' })
const blankLoveMeta = () => ({
  startDate: '2023-05-20',
  partner: '待寻找',
  city: '西安 · 重庆',
  motto: '一个人也很好，一个人也在认真生活。',
  stats: [
    { label: '等待相遇', value: '0', unit: '天' },
    { label: '期待见面', value: '∞', unit: '次' },
    { label: '想去的地方', value: '11', unit: '座城市' },
    { label: '未来的合影', value: '待定', unit: '' },
  ],
})
const fallbackSeries = () => [{ name: '新系列', count: 0, note: '', color: COLOR_OPTIONS[0].value }]
