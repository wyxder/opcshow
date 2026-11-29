import { AnimatePresence, motion } from 'framer-motion'
import {
  ChevronRight,
  Clock,
  Eye,
  Heart,
  ListTree,
  MessageSquareQuote,
  Pencil,
  Send,
  Share2,
  Trash2,
  Type,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Modal } from '@/components/ui/Modal'
import { Pill } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/Toast'
import { setAssistantContext } from '@/lib/assistant'
import { articleById, articles } from '@/data/articles'
import { BlockView } from '@/components/content/BlockView'
import { articleMeta } from '@/data/articles.index'
import { profile } from '@/data/site'
import { cn, newId, readableInk, usePrefersReducedMotion } from '@/lib/utils'
import { articleJsonLd, useSeo } from '@/lib/seo'
import { STORAGE_KEYS, arrayOf, isStringArray, writeStoredStrict, isRecordOf, readStored, writeStored } from '@/lib/storage'
import { serverConfig } from '@/services/config'
import { getArticle, type AdminArticle } from '@/services/content'


export default function Reader() {
  const { id } = useParams()
  const [bookmarks, setBookmarks] = useState<string[]>(() => readStored<string[]>(STORAGE_KEYS.readingBookmarks, [], isStringArray))
  const [bookmarkError, setBookmarkError] = useState('')
  const [remote, setRemote] = useState<AdminArticle | null>(null)
  const [loading, setLoading] = useState(serverConfig.enabled)
  const [loadError, setLoadError] = useState('')
  const article = serverConfig.enabled ? (remote?.id === id ? remote : null) : articleById(id)
  useEffect(() => {
    if (!serverConfig.enabled || !id) return
    let alive = true
    setLoading(true); setLoadError(''); setRemote(null)
    getArticle(id).then((a) => { if (alive) setRemote(a) }).catch((e) => { if (alive) setLoadError(e.message) }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [id])
  const [resumeAt] = useState(() => readStored<Record<string, string>>(STORAGE_KEYS.readingPos, {})[id ?? ''])
  const [active, setActive] = useState('')
  const [progress, setProgress] = useState(0)
  const [tocOpen, setTocOpen] = useState(false)
  /** F-06 字号三档：只影响正文，不改标题层级 */
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md')
  const bodyRef = useRef<HTMLDivElement>(null)

  // fx.md S3 / S4：文章页自己的一套 title/description + Article 结构化数据
  useSeo({
    title: article ? `${article.title} · 晓叶` : '文章不存在 · 晓叶',
    description: article?.abstract,
    ogType: article ? 'article' : 'website',
    jsonLd: article
      ? articleJsonLd({
        id: article.id,
        title: article.title,
        abstract: article.abstract,
        date: article.date,
        sectionTitle: article.sections[0]?.title,
      })
      : undefined,
  })

  const ids = useMemo(
    () => (article ? article.sections.flatMap((s) => [s.id, ...s.subs.map((x) => x.id)]) : []),
    [article],
  )

  // F-06 / X-05：助手上下文精确到当前小节，不再只传标题
  useEffect(() => {
    if (!article) return
    const section = article.sections.find((s) => s.id === active || s.subs.some((x) => x.id === active))
    const sub = section?.subs.find((x) => x.id === active)
    setAssistantContext({
      articleId: article.id,
      articleTitle: article.title,
      sectionId: active || section?.id,
      sectionTitle: sub?.title ?? section?.title,
    })
  }, [article, active])

  useEffect(() => () => setAssistantContext({}), [])

  // 切换文章时清掉上一章的小节，避免助手短暂带着错误上下文
  useEffect(() => {
    setActive('')
  }, [article?.id])

  // F-06：进入文章不再自动滚到上次阅读位置（避免“点进来就自己往下跳”的观感）；
  // 仅保留当前小节写入，方便日后做“继续阅读”入口，但不主动 scrollIntoView。
  useEffect(() => {
    if (!article || !active) return
    const map = readStored<Record<string, string>>(STORAGE_KEYS.readingPos, {}, isRecordOf((v) => typeof v === 'string'))
    writeStored(STORAGE_KEYS.readingPos, { ...map, [article.id]: active })
  }, [article, active])

  useEffect(() => {
    if (!article) return
    const onScroll = () => {
      const el = bodyRef.current
      if (el) {
        const rect = el.getBoundingClientRect()
        const total = rect.height - window.innerHeight * 0.5
        const passed = Math.min(Math.max(-rect.top + 120, 0), Math.max(total, 1))
        setProgress(Math.round((passed / Math.max(total, 1)) * 100))
      }
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [article])

  useEffect(() => {
    if (!article) return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActive(visible[0].target.id)
      },
      { rootMargin: '-110px 0px -68% 0px', threshold: 0 },
    )
    ids.forEach((sid) => {
      const el = document.getElementById(sid)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [article, ids])

  if (!article) {
    if (loading) return <div className="shell py-12" role="status">正在读取文章…</div>
    if (loadError) return <div className="shell py-12" role="alert">{loadError} <Link to="/learn">返回目录</Link></div>
    return (
      <div className="shell flex min-h-[50vh] flex-col items-center justify-center text-center">
        <p className="font-display text-[60px] font-extrabold leading-none text-ink/10">N/A</p>
        <p className="mt-3 font-hand text-2xl text-coral">这篇文章还没写，或者链接错了。</p>
        <Link to="/learn" className="btn-ink mt-5">
          回知识库
        </Link>
      </div>
    )
  }

  const fontLabel = { sm: '小', md: '中', lg: '大' }[fontSize]
  const cycleFont = () => setFontSize((s) => (s === 'sm' ? 'md' : s === 'md' ? 'lg' : 'sm'))

  const TocTree = ({ onNavigate }: { onNavigate?: () => void }) => (
    <div className="space-y-1">
      <div className="mb-3 flex items-start gap-2 rounded-lg bg-ink px-2.5 py-2 text-paper">
        <ListTree size={12} className="mt-0.5 shrink-0 text-lime" />
        <span className="line-clamp-2 text-[10.5px] font-medium leading-snug">{article.title}</span>
      </div>
      {article.sections.map((s) => {
        const sectionActive = active === s.id || s.subs.some((x) => x.id === active)
        return (
          <div key={s.id}>
            <a
              href={`#${s.id}`}
              onClick={onNavigate}
              className={cn(
                'flex items-start gap-1.5 rounded-md px-2 py-1.5 text-[11.5px] leading-snug transition-colors',
                sectionActive ? 'bg-lime/40 font-semibold text-ink' : 'text-ink/55 hover:bg-paper hover:text-ink',
              )}
            >
              <ChevronRight size={11} className={cn('mt-0.5 shrink-0 transition-transform', sectionActive && 'rotate-90')} />
              <span className="break-words">{s.title}</span>
            </a>
            <div className="ml-3 border-l border-ink/12 pl-2">
              {s.subs.map((sub) => (
                <a
                  key={sub.id}
                  href={`#${sub.id}`}
                  onClick={onNavigate}
                  className={cn(
                    'block rounded-md px-2 py-1.5 text-[10.5px] leading-snug transition-colors',
                    active === sub.id ? 'bg-coral/15 font-medium text-coral' : 'text-ink/45 hover:bg-paper hover:text-ink',
                  )}
                >
                  <span className="break-words">{sub.title}</span>
                </a>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )

  return (
    <div className="shell">
      {/* breadcrumb：窄屏下标题截断，不把面包屑顶成两行乱序 */}
      <div className="mb-4 flex flex-nowrap items-center gap-1.5 overflow-hidden font-mono text-[9.5px] tracking-wide text-ink/40">
        <Link to="/learn" className="shrink-0 hover:text-ink">
          AI知识库
        </Link>
        <ChevronRight size={10} className="shrink-0" />
        <span className="hidden shrink-0 sm:inline">{article.category}</span>
        <ChevronRight size={10} className="hidden shrink-0 sm:inline" />
        <span className="min-w-0 truncate text-ink/70">{article.title}</span>
      </div>

      {/* grid-cols-1：移动端列宽锁到 minmax(0,1fr)，否则代码块的 min-w-max 会把整页撑宽 */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[236px_minmax(0,1fr)] lg:gap-7">
        {/* TOC desktop */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto pb-6 no-scrollbar">
            <p className="mb-2 font-mono text-[9px] tracking-[0.2em] text-ink/35">CONTENTS · 三级目录</p>
            <TocTree />
          </div>
        </aside>

        {/* article */}
        <article className="min-w-0">
          <header className="relative overflow-hidden rounded-[18px] border-1.5 border-ink bg-cream p-4 shadow-hard sm:rounded-[24px] sm:p-8">
            <div className="pointer-events-none absolute inset-0 grid-paper opacity-50" />
            <div className="relative">
              <div className="flex flex-wrap items-center gap-2">
                <span className="tag" style={{ background: `color-mix(in srgb, ${article.accent} 25%, transparent)` }}>
                  {article.category}
                </span>
                {article.tags.map((t) => (
                  <Pill key={t}># {t}</Pill>
                ))}
              </div>
              <h1 className="mt-3 text-[clamp(21px,6vw,40px)] font-extrabold leading-[1.15] sm:mt-4 sm:leading-[1.08]">{article.title}</h1>
              <p className="mt-2.5 max-w-2xl text-[13px] leading-relaxed text-ink-soft sm:mt-3 sm:text-[14px]">{article.subtitle}</p>
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-dashed border-ink/15 pt-3.5 sm:mt-5 sm:pt-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border-1.5 border-ink bg-lime text-[11px] font-bold">魏</span>
                  <div className="leading-tight">
                    <p className="text-[11.5px] font-semibold">{profile.name}</p>
                    <p className="font-mono text-[9.5px] tracking-widest text-ink/35">AI 全栈 / 智能体开发</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 font-mono text-[9px] text-ink/45 sm:gap-x-3 sm:text-[9.5px]">
                  <span>{article.date}</span>
                  <span className="flex items-center gap-1">
                    <Clock size={10} /> {article.readMin} min
                  </span>
                  <span className="flex items-center gap-1">
                    <Eye size={10} /> {article.views}
                  </span>
                  <button
                    onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/learn/${article.id}${active ? `#${active}` : ''}`)}
                    className="flex items-center gap-1 rounded-full border border-ink/20 px-2 py-0.5 transition hover:bg-lime/40"
                  >
                    <Share2 size={10} /> 复制链接
                  </button>
                  <button aria-pressed={bookmarks.includes(article.id)} onClick={() => {
                    const next = bookmarks.includes(article.id) ? bookmarks.filter((key) => key !== article.id) : [...bookmarks, article.id]
                    try { writeStoredStrict(STORAGE_KEYS.readingBookmarks, next); setBookmarks(next); setBookmarkError('') } catch { setBookmarkError('收藏保存失败，请清理空间') }
                  }}>{bookmarks.includes(article.id) ? '已收藏（本机）' : '收藏文章'}</button><span role="status">{bookmarkError}</span>
                  {resumeAt && ids.includes(resumeAt) && <button onClick={() => document.getElementById(resumeAt)?.scrollIntoView({ behavior: 'smooth' })}>继续上次阅读</button>}
                  <button
                    onClick={cycleFont}
                    aria-label={`切换正文字号，当前${fontLabel}`}
                    className="flex items-center gap-1 rounded-full border border-ink/20 px-2 py-0.5 transition hover:bg-lime/40"
                  >
                    <Type size={10} /> 字号 · {fontLabel}
                  </button>
                </div>
              </div>
            </div>
          </header>

          <div className="mt-4 rounded-2xl border border-ink/12 bg-lime/20 px-4 py-3.5 sm:mt-5 sm:px-5 sm:py-4">
            <p className="font-mono text-[9px] tracking-[0.16em] text-ink/40">TL;DR</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink/75">{article.abstract}</p>
          </div>

          <div
            ref={bodyRef}
            className={cn('prose-read mt-8', fontSize === 'sm' && 'reader-sm', fontSize === 'lg' && 'reader-lg')}
          >
            {article.sections.map((s) => (
              <section key={s.id}>
                <h2 id={s.id} className="scroll-mt-28">
                  {s.title}
                </h2>
                {s.lead && <p className="-mt-2 mb-5 font-hand text-[20px] text-coral">{s.lead}</p>}
                {s.subs.map((sub) => (
                  <div key={sub.id}>
                    <h3 id={sub.id} className="scroll-mt-28">
                      {sub.title}
                    </h3>
                    {sub.blocks.map((b, i) => (
                      <BlockView key={i} block={b} />
                    ))}
                  </div>
                ))}
              </section>
            ))}
          </div>

          <nav aria-label="相关文章" className="mt-8 rounded-xl border border-ink/20 p-4"><h2 className="font-bold">继续阅读</h2>{articleMeta.filter((a) => a.id !== article.id).sort((a, b) => Number(b.category === article.category) - Number(a.category === article.category)).slice(0, 3).map((a) => <Link className="mt-2 block underline" key={a.id} to={'/learn/' + a.id}>{a.title}{bookmarks.includes(a.id) ? ' · 已收藏' : ''}</Link>)}</nav>
          <ArticleComments articleId={article.id} />
        </article>
      </div>

      {/* mobile toc trigger：抬到底部菜单栏与 AI 助手同一水平线，不再被底栏压住 */}
      <button
        onClick={() => setTocOpen(true)}
        className="fixed bottom-[calc(88px+env(safe-area-inset-bottom))] left-4 z-[55] flex items-center gap-2 rounded-full border-1.5 border-ink bg-cream px-3.5 py-2.5 text-[11.5px] font-medium shadow-hard lg:hidden"
      >
        <ListTree size={13} /> 目录 · {progress}%
      </button>

      <Modal open={tocOpen} onClose={() => setTocOpen(false)} title="本文目录" kicker="CONTENTS · 三级">
        <div className="px-4 py-4">
          <TocTree onNavigate={() => setTocOpen(false)} />
        </div>
      </Modal>

    </div>
  )
}

/* ------------------------------- article comments ------------------------------- */
/**
 * 文章末尾评论区（本机存储）。
 * - 数据按文章 id 归档在 localStorage（STORAGE_KEYS.articleComments），读写走 storage.ts 统一入口；
 * - 只做「输入 → 落到本机 → 渲染」的最小闭环，不冒充真实社区（明确「仅本机可见」提示）；
 * - 颜色、边框、阴影全部沿用站点主题 token，五套主题与对比度门禁继续生效。
 */
type ArticleComment = {
  id: string
  articleId: string
  name: string
  text: string
  time: string
  color: string
  likes: number
}

const commentPalette = [
  'rgb(var(--c-lime))',
  'rgb(var(--c-coral))',
  'rgb(var(--c-sky))',
  'rgb(var(--c-grape))',
  'rgb(var(--c-rose))',
  'rgb(var(--c-surface))',
]

const isArticleComment = (v: unknown): v is ArticleComment =>
  !!v && typeof v === 'object' && typeof (v as ArticleComment).id === 'string' && typeof (v as ArticleComment).text === 'string'

const commentTimeLabel = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function ArticleComments({ articleId }: { articleId: string }) {
  const [all, setAll] = useState<ArticleComment[]>(() =>
    readStored<ArticleComment[]>(STORAGE_KEYS.articleComments, [], arrayOf<ArticleComment>(isArticleComment)),
  )
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [color, setColor] = useState(commentPalette[0])
  const [liked, setLiked] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const reduce = usePrefersReducedMotion()
  const { show, node } = useToast()

  useEffect(() => {
    writeStored(STORAGE_KEYS.articleComments, all)
  }, [all])

  const list = useMemo(() => all.filter((c) => c.articleId === articleId), [all, articleId])

  const submit = () => {
    if (sending) return
    const body = text.trim()
    if (!body) {
      show('先写点什么吧')
      return
    }
    setSending(true)
    const c: ArticleComment = {
      id: newId('c'),
      articleId,
      name: name.trim() || '匿名读者',
      text: body.slice(0, 200),
      time: commentTimeLabel(),
      color,
      likes: 0,
    }
    setAll((l) => [c, ...l])
    setText('')
    show('评论已留在本机，只你自己看得到')
    setSending(false)
  }

  const like = (id: string) => {
    const already = liked.includes(id)
    setLiked((l) => (already ? l.filter((x) => x !== id) : [...l, id]))
    setAll((a) => a.map((c) => (c.id === id ? { ...c, likes: Math.max(0, c.likes + (already ? -1 : 1)) } : c)))
  }

  const remove = (id: string) => setAll((a) => a.filter((c) => c.id !== id))

  return (
    <section aria-label="文章评论" className="mt-10 overflow-hidden rounded-[22px] border-1.5 border-ink bg-cream shadow-hard-sm">
      {/* 头部条 */}
      <div className="relative flex items-center justify-between gap-3 border-b border-ink/12 bg-gradient-to-r from-lime/40 via-cream to-sky/25 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border-1.5 border-ink bg-paper">
            <MessageSquareQuote size={17} />
          </span>
          <div>
            <h2 className="text-[15px] font-extrabold leading-none">评论区</h2>
            <p className="mt-1 font-mono text-[9px] tracking-[0.16em] text-ink/45">{list.length} 条 · LOCAL ONLY</p>
          </div>
        </div>
        <span className="hidden max-w-[46%] text-right font-hand text-[15px] leading-snug text-ink/55 sm:block">
          有共鸣、有疑问，都可以说两句。
        </span>
      </div>

      {/* 输入区 */}
      <div className="px-5 pt-4">
        <div className="rounded-2xl border border-ink/12 bg-paper p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-1.5 border-ink font-display text-[13px] font-extrabold"
              style={{ background: color, color: readableInk(color) }}
              aria-hidden
            >
              {(name.trim() || '读').slice(0, 1)}
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={12}
              placeholder="怎么称呼你？（可留空）"
              aria-label="你的名字"
              className="min-w-[120px] flex-1 rounded-lg border border-ink/15 bg-cream px-3 py-1.5 text-[12px] outline-none transition focus:border-ink"
            />
            <div className="flex items-center gap-1.5" role="group" aria-label="评论颜色">
              {commentPalette.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`选择颜色 ${c}`}
                  aria-pressed={color === c}
                  className={cn('h-5 w-5 rounded-full border-1.5 transition', color === c ? 'scale-110 border-ink' : 'border-ink/20 hover:border-ink/50')}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={200}
            rows={3}
            placeholder="这篇里最戳你的是哪一段？或者，你想反问什么？"
            aria-label="评论内容"
            className="mt-2.5 w-full resize-none rounded-xl border border-ink/15 bg-cream px-3 py-2.5 text-[12.5px] leading-relaxed outline-none transition focus:border-ink"
          />

          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1 font-mono text-[9px] text-ink/35">
              <Pencil size={10} /> 仅存本机 · {text.length}/200
            </p>
            <button
              type="button"
              onClick={submit}
              disabled={sending}
              className="btn-ink inline-flex items-center gap-1.5 !py-2 !text-[12px] disabled:opacity-50"
            >
              <Send size={13} /> 留下评论
            </button>
          </div>
        </div>
      </div>

      {/* 列表 */}
      <div className="px-5 pb-5 pt-4">
        {list.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink/20 bg-paper/50 px-4 py-8 text-center">
            <p className="font-hand text-[18px] text-ink/45">还没有人说话，来做第一个吧。</p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            <AnimatePresence initial={false}>
              {list.map((c) => {
                const isLiked = liked.includes(c.id)
                return (
                  <motion.li
                    key={c.id}
                    layout={!reduce}
                    initial={reduce ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.24, ease: 'easeOut' }}
                    className="group flex items-start gap-3 rounded-2xl border border-ink/12 bg-paper px-3.5 py-3 transition-colors hover:border-ink/30"
                  >
                    <span
                      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-1.5 border-ink font-display text-[13px] font-extrabold"
                      style={{ background: c.color, color: readableInk(c.color) }}
                      aria-hidden
                    >
                      {c.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-[12.5px] font-bold">{c.name}</span>
                        <span className="font-mono text-[9.5px] text-ink/35">{c.time}</span>
                      </p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-ink/70">{c.text}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-center gap-1 sm:flex-row sm:gap-1.5">
                      <button
                        type="button"
                        onClick={() => like(c.id)}
                        aria-pressed={isLiked}
                        aria-label="点赞评论"
                        className={cn(
                          'inline-flex min-h-[28px] items-center gap-1 rounded-full border px-2 font-mono text-[10px] transition',
                          isLiked ? 'border-coral bg-coral/15 text-coral' : 'border-ink/15 text-ink/45 hover:border-ink/40 hover:text-ink',
                        )}
                      >
                        <Heart size={11} className={cn(isLiked && 'fill-current')} />
                        {c.likes}
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(c.id)}
                        aria-label="删除评论"
                        className="flex h-7 w-7 items-center justify-center rounded-full text-ink/25 transition hover:bg-coral/10 hover:text-coral"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {node}
    </section>
  )
}
