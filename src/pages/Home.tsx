import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Bike,
  BookOpen,
  Bug,
  Camera,
  Code2,
  Coffee,
  Film,
  Github,
  Heart,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  Music,

  Quote,
  Rocket,
  Trophy,
  Zap,


} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ConnectModal } from '@/components/ConnectModal'
import { BlindBox } from '@/components/BlindBox'
import { CertificateGallery } from '@/components/CertificateGallery'
import { ProjectCover, ProjectModal } from '@/components/ProjectModal'
import { Room3D } from '@/components/Room3D'
import { Modal } from '@/components/ui/Modal'
import { CountUp, Marquee, Plate, Reveal, SectionHead } from '@/components/ui/primitives'
import { articleMeta } from '@/data/articles.index'
import { moments, trips } from '@/data/life'
import { awards, figures, focusNow, hobbies, profile, skillGroups, techStack } from '@/data/site'
import { projects } from '@/data/projects'
import type { Project } from '@/data/projects'
import { cn, usePrefersReducedMotion } from '@/lib/utils'
import { personJsonLd, useSeo } from '@/lib/seo'
import { lookupMedia } from '@/data/media'
import './Home.css'

const colorMap: Record<string, string> = {
  lime: 'rgb(var(--c-lime))',
  coral: 'rgb(var(--c-coral))',
  blue: 'rgb(var(--c-blue))',
  grape: 'rgb(var(--c-grape))',
  rose: 'rgb(var(--c-rose))',
  sky: 'rgb(var(--c-sky))',
  amber: 'rgb(var(--c-amber))',
  sand: 'rgb(var(--c-surface-2))',
  cream: 'rgb(var(--c-surface))',
}

/** 首屏跑马灯：不正经版个人标签，替代原奖项清单，颜色轮换避免整条一个色。 */
const funTags = [
  { icon: Coffee, text: '咖啡因驱动的代码生成器', color: colorMap.coral },
  { icon: Bug, text: 'Bug 的亲生父母，已和解', color: colorMap.grape },
  { icon: Rocket, text: '想法很多，上线也不少', color: colorMap.blue },
  { icon: Zap, text: 'Vibe Coding 十级选手', color: colorMap.amber },
  { icon: Moon, text: '23:00 后自动切换夜猫子模式', color: colorMap.grape },
  { icon: MessageCircle, text: '2.3w 粉丝的赛博话痨', color: colorMap.rose },
  { icon: Camera, text: '薛定谔的摄影师，出片看缘分', color: colorMap.blue },
  { icon: Code2, text: '全栈工程师，全栈都在咖啡里', color: colorMap.coral },
  { icon: Bike, text: '骑行爱好者，追风也追 deadline', color: colorMap.sky },
  { icon: Heart, text: '热爱生活，也热爱 Debug', color: colorMap.rose },
]

/** 跑马灯上下封边彩带：同色系渐变，与黑线组成「黑—彩—黑」的包边 */
const marqueeRibbon =
  'linear-gradient(90deg, rgb(var(--c-coral)), rgb(var(--c-grape)) 22%, rgb(var(--c-blue)) 44%, rgb(var(--c-amber)) 64%, rgb(var(--c-rose)) 82%, rgb(var(--c-coral)))'

const hobbyIcons = [Code2, Bike, Coffee, Camera, Film, BookOpen]

/** 兴趣爱好卡片：优先真实照片，加载失败回退到彩色图标块，绝不出现破图 */
function HobbyCard({ hobby, index }: { hobby: (typeof hobbies)[number]; index: number }) {
  const [failed, setFailed] = useState(false)
  // 兴趣图同样优先用构建期 WebP 派生图（如 coding.png 791KB → 33KB），原图兜底
  const media = hobby.image ? lookupMedia(hobby.image) : null
  const Icon = hobbyIcons[index % hobbyIcons.length]
  return (
    <div
      className="group relative overflow-hidden rounded-lg border-1.5 border-ink bg-cream text-center transition-transform hover:-translate-y-1 hover:rotate-0"
      style={{ transform: `rotate(${hobby.rotate}deg)` }}
    >
      <div className="relative h-16 overflow-hidden rounded-t-md" style={{ background: `color-mix(in srgb, ${colorMap[hobby.color]} 50%, transparent)` }}>
        {hobby.image && !failed ? (
          <img
            src={media?.src ?? hobby.image}
            srcSet={media?.srcSet}
            sizes="(max-width: 640px) 30vw, 150px"
            width={media?.width}
            height={media?.height}
            alt={hobby.title}
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Icon size={22} />
          </div>
        )}
      </div>
      <div className="px-1 py-1.5">
        <p className="text-[10.5px] font-semibold leading-tight">{hobby.title}</p>
        <p className="font-hand text-[11.5px] leading-tight text-ink/45">{hobby.note}</p>
      </div>
    </div>
  )
}

/* -------------------------------- typewriter ------------------------------- */
/** 身份句随机切换的候选短语——每次从「不是当前这条」里随机挑一个，避免连着重复 */
const heroRoles = [
  'AI 应用与智能体开发者',
  'AI大模型算法爱好者',
  'AI全栈赛博工程师',
  '多模态 AI 方向研究生',
  'AI 商业产品创造者',
]

/**
 * 打字机特效：逐字打出 → 停顿 → 逐字删除 → 换下一条随机短语。
 * reduced-motion 下静止显示第一条，不跑逐帧定时器。
 */
function Typewriter({ words }: { words: string[] }) {
  const reduce = usePrefersReducedMotion()
  const [wi, setWi] = useState(0)
  const [text, setText] = useState('')
  const [phase, setPhase] = useState<'typing' | 'pausing' | 'deleting'>('typing')

  const nextWord = () => setWi((cur) => {
    if (words.length <= 1) return cur
    let n = cur
    while (n === cur) n = Math.floor(Math.random() * words.length)
    return n
  })

  useEffect(() => {
    if (reduce) { setText(words[0]); return }
    const full = words[wi]
    let timer: number
    if (phase === 'typing') {
      if (text.length < full.length) timer = window.setTimeout(() => setText(full.slice(0, text.length + 1)), 110)
      else timer = window.setTimeout(() => setPhase('deleting'), 2200)
    } else if (phase === 'deleting') {
      if (text.length > 0) timer = window.setTimeout(() => setText(full.slice(0, text.length - 1)), 45)
      else { nextWord(); setPhase('typing') }
    }
    return () => window.clearTimeout(timer)
  }, [text, phase, wi, words, reduce])

  const longest = useMemo(() => words.reduce((a, b) => (b.length > a.length ? b : a), ''), [words])

  return (
    <span className="scene-type relative inline-grid max-w-full" aria-label={words.join('，')}>
      <span className="invisible col-start-1 row-start-1" aria-hidden>{longest}</span>
      <span className="col-start-1 row-start-1" aria-hidden>
        {text}
        {!reduce && <span className="scene-caret ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-blink align-middle" />}
      </span>
    </span>
  )
}

/* ---------------------------------- hero ---------------------------------- */
const pad2 = (x: number) => String(x).padStart(2, '0')


/**
 * 3D 首屏里的自我介绍浮层。
 *
 * 复用文字版 Hero 的文案与视觉语言（Hi，我是 / 晓叶 / 我是一名 … / CTA），
 * 叠在 3D 场景之上：桌面左中，移动端顶部两行。这样 3D 场景仍然铺满整屏，
 * 左侧信息区不会挤压房子，移动端也不会被文案或按钮遮挡。
 */
function SceneHero({ onContact, panelOpen, night }: { onContact: () => void; panelOpen: boolean; night: boolean }) {
  // 面板打开时整块淡出、禁用交互，让内容面板独占视线
  const fade = panelOpen ? 'opacity-0 -translate-y-2 pointer-events-none' : 'opacity-100 translate-y-0'
  // 底色是房子场景（白天浅蓝天空 / 夜间深蓝夜空），文字用场景色板而不是站点主题色：
  // terminal 这类深色主题的浅色 ink 会直接糊在浅蓝天空上。
  const base = `scene-hero ${night ? 'is-night' : ''} transition-all duration-300 ease-out`
  return (
    <>
      {/* 移动端：顶部两行，房子在下方居中；面板打开时整块淡出隐藏 */}
      <div className={`${base} ${fade} pointer-events-none absolute inset-x-0 top-[164px] z-20 pl-10 pr-2 lg:hidden`}>
        <div className="flex items-baseline justify-center gap-2 text-center">
          <span className="scene-dim text-[13.5px] font-bold">Hi，我是</span>
          <span className="hero-name text-[34px] font-black leading-none tracking-[-0.05em]">晓叶</span>
          <span aria-hidden className="animate-wiggle text-[21px] leading-none">👋</span>
        </div>
        <p className="scene-body mt-2 text-center text-[15.5px] font-bold">
          我是一名 <Typewriter words={heroRoles} />
        </p>
      </div>

      {/* 桌面：左中，组件放大并整体左移；面板打开时整块淡出隐藏 */}
      <div className={`${base} ${fade} pointer-events-none absolute inset-0 z-20 hidden lg:block`}>
        <div className="relative mx-auto h-full w-full max-w-[1240px] px-5">
          <div className="pointer-events-auto absolute inset-y-0 -left-4 flex w-[520px] flex-col justify-center xl:-left-6">
            <div className="flex items-baseline gap-2">
              <span className="scene-dim text-[16px] font-bold">Hi，我是</span>
            </div>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="hero-name text-[clamp(60px,6.4vw,98px)] font-black leading-[0.98] tracking-[-0.055em]">晓叶</span>
              <span aria-hidden className="animate-wiggle text-[clamp(28px,3vw,44px)] leading-none">👋</span>
            </div>
            <p className="scene-body mt-4 text-[clamp(18px,1.6vw,24px)] font-bold leading-snug">
              我是一名 <Typewriter words={heroRoles} />
            </p>
            <p className="scene-soft mt-3 max-w-[460px] text-[14px] leading-[1.9]">
              研2多模态AI方向，综测1/193，国奖9，省奖15，线下黑客松10+，万粉自媒体科技博主，杭州初芯OPC社区课程讲师，华为开发者高级认证，字节工程训练营，腾讯产品及AI训练营优秀学员，AI黑客松西安交通大学站第一名，字节Trae AI大赛先锋奖，很高兴认识老师~
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <a href="#projects" className="hero-cta-primary group">
                <Rocket size={16} className="transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                看看我的项目
              </a>
              <button type="button" onClick={onContact} className="hero-cta-secondary">
                <Mail size={15} /> 联系我
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

/* -------------------------------- carousel -------------------------------- */

function ProjectCarousel({ onOpen, paused }: { onOpen: (p: Project) => void; paused?: boolean }) {
  const list = projects
  const n = list.length
  const [index, setIndex] = useState(0)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const reduce = usePrefersReducedMotion()
  const hold = hover || focus || !!paused
  // 移动端相邻卡多露出一截，才能点击两侧卡片切换（桌面保持 100% 位移）
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)')
    const onChange = () => setNarrow(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  // 鼠标拖拽结束的瞬间会紧跟一次 click：用时间戳吞掉这次误触，避免「滑完又打开弹窗」
  const dragEndedAt = useRef(0)

  const go = (next: number) => setIndex(((next % n) + n) % n)

  // 自动切换（每 2s 前进一张）；悬停 / 聚焦 / 弹窗打开 / reduced-motion 时暂停
  useEffect(() => {
    if (hold || reduce) return
    const t = window.setInterval(() => setIndex((i) => (i + 1) % n), 2000)
    return () => window.clearInterval(t)
  }, [hold, reduce, n])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      go(index - 1)
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      go(index + 1)
    }
  }

  /** 鼠标 / 触控板左右拖动切换：位移超过卡片宽度的 12% 就翻页，否则回弹 */
  const handleDragEnd = (offsetX: number) => {
    dragEndedAt.current = Date.now()
    if (Math.abs(offsetX) < 40) return
    go(offsetX < 0 ? index + 1 : index - 1)
  }

  // 环形最短偏移：rel 0=主卡，±1=相邻露出，±2=更外层
  const relOf = (i: number) => {
    const d = (((i - index) % n) + n) % n
    return d > n / 2 ? d - n : d
  }

  return (
    <section id="projects" className="scroll-mt-28">
      <div className="relative">
        {/* 标题行独立于卡片：不再用带标题的边框把整组卡片包起来 */}
        <div className="relative mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 min-w-9 items-center justify-center rounded-lg border-1.5 border-ink bg-lime px-2 font-mono text-[11px] font-bold">
              02
            </span>
            <div>
              <h2 className="text-[clamp(24px,3.4vw,38px)] font-extrabold leading-none">精选项目</h2>
              <p className="mt-1.5 font-mono text-[9px] tracking-[0.22em] text-ink/40">FEATURED PROJECTS / BUILD LOG</p>
            </div>
          </div>
          {/* 桌面：PREV / 01 07 / NEXT 三段式；移动端简化为下方指示点 */}
          <div className="hidden items-center gap-2 sm:flex">
            <button
              onClick={() => go(index - 1)}
              aria-label="上一个项目"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/25 text-ink transition hover:border-ink hover:bg-lime hover:text-ink"
            >
              <ArrowLeft size={14} />
            </button>
            <span className="min-w-[52px] text-center font-mono text-[10px] tracking-[0.14em] text-ink/55">
              {pad2(index + 1)} / {pad2(n)}
            </span>
            <button
              onClick={() => go(index + 1)}
              aria-label="下一个项目"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/25 text-ink transition hover:border-ink hover:bg-lime hover:text-ink"
            >
              <ArrowRight size={14} />
            </button>
          </div>
        </div>

        {/* 卡片轨道：overflow-x:clip 裁掉平移到视口外的相邻卡，
            避免移动端文档被撑宽（用户表现为整页可横向滑、顶部品牌区被"拉长"）。
            clip 不像 hidden 会把 y 轴变 auto，阴影与 focus outline 不受影响。 */}
        <div
          className="relative outline-none overflow-x-clip"
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onKeyDown={onKeyDown}
          tabIndex={0}
          role="group"
          aria-roledescription="轮播"
          aria-label="精选项目，可用左右方向键切换"
        >
          {/* 足够的高度让绝对定位的卡片不被裁切 */}
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 h-[300px] w-[min(680px,88%)] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-30 blur-3xl transition-colors duration-500"
            style={{ background: `color-mix(in srgb, ${list[index].accent} 60%, transparent)` }}
          />
          <div className="relative h-[640px] sm:h-[740px]">
            {list.map((p, i) => {
              const rel = relOf(i)
              const ar = Math.abs(rel)
              const isMain = rel === 0
              // 主卡居中，相邻卡在两侧露出并压暗
              return (
                <div
                  key={p.id}
                  className="absolute inset-0 flex items-center justify-center px-4 sm:px-6"
                  style={{
                    zIndex: 30 - ar,
                    // 外层铺满舞台，若可点击会拦住左右相邻卡露出的部分；
                    // 统一禁用，只在内层真实卡片上恢复点击，点两侧卡即可切换。
                    pointerEvents: 'none',
                    visibility: ar <= 1 ? 'visible' : 'hidden',
                  }}
                  aria-hidden={!isMain}
                >
                  <motion.div
                    initial={false}
                    style={{ pointerEvents: ar <= 1 ? 'auto' : 'none' }}
                    animate={{
                      x: `${rel * (narrow ? 82 : 100)}%`,
                      scale: isMain ? 1 : 0.88,
                      opacity: isMain ? 1 : 0.38,
                    }}
                    transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 300, damping: 30 }}
                    drag={reduce ? false : 'x'}
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.14}
                    dragMomentum={false}
                    onDragEnd={(_, info) => handleDragEnd(info.offset.x)}
                    onClick={() => {
                      if (Date.now() - dragEndedAt.current < 220) return
                      if (isMain) onOpen(p)
                      else go(i)
                    }}
                    className={cn(
                      'w-full max-w-[640px] select-none',
                      reduce ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing',
                      isMain && 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime',
                    )}
                  >
                    <div
                      className="relative overflow-hidden rounded-[22px] border border-ink/12 bg-cream/55 p-4 text-ink backdrop-blur-xl sm:p-5"
                      style={{
                        // 阴影统一染成项目主色的柔光，不用灰色投影；两侧卡更轻
                        boxShadow: isMain
                          ? `0 0 0 1px color-mix(in srgb, ${p.accent} 45%, transparent), 0 30px 64px -34px color-mix(in srgb, ${p.accent} 50%, transparent)`
                          : `0 24px 56px -40px color-mix(in srgb, ${p.accent} 40%, transparent)`,
                      }}
                    >
                      <div
                        className="pointer-events-none absolute inset-0 opacity-[0.12]"
                        style={{ background: `radial-gradient(120% 100% at 100% 0%, ${p.accent} 0%, transparent 62%)` }}
                      />
                      <div className="pointer-events-none absolute inset-0 grid-paper opacity-[0.05]" />

                      <div className="relative flex flex-col">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] tracking-[0.18em] text-ink/45">
                            {pad2(i + 1)} / {pad2(n)} · {p.role}
                          </span>
                          {p.award && (
                            <span className="inline-flex max-w-[62%] items-center gap-1 truncate rounded-full border border-ink/15 bg-lime/60 px-2 py-0.5 text-[9.5px] font-medium text-ink">
                              <Award size={9} className="shrink-0" />
                              <span className="truncate">{p.award}</span>
                            </span>
                          )}
                        </div>
                        {/* 封面：按图片原始比例完整显示，宽度铺满、无左右上下空白 */}
                        <div className="relative mt-2.5 overflow-hidden rounded-[14px] border border-ink/12">
                          {/* 当前主卡立即加载（派生图仅几十 KB），两侧卡仍懒加载，避免首屏 3D 资源被抢带宽 */}
                          <ProjectCover project={p} natural eager={isMain} />
                          <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-cream/80 via-cream/10 to-transparent" />
                          <span className="pointer-events-none absolute inset-x-3 bottom-2 flex items-end justify-between gap-2">
                            <span className="truncate font-mono text-[9px] tracking-[0.16em] text-ink/80">{p.en}</span>
                            <span className="shrink-0 font-mono text-[9px] text-ink/65">{p.period}</span>
                          </span>
                        </div>
                        {/* 标题行：GitHub / 立即体验按钮紧跟在标题后面，窄屏自动换行 */}
                        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2">
                          <h3 className="min-w-0 text-[clamp(20px,2.6vw,27px)] font-extrabold leading-[1.12]">{p.title}</h3>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {p.github && (
                              <a
                                href={p.github}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                onPointerDown={(e) => e.stopPropagation()}
                                draggable={false}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-ink/25 bg-cream/70 text-ink/70 transition hover:-translate-y-0.5 hover:border-ink hover:bg-ink hover:text-paper"
                                aria-label={`查看 ${p.title} 的 GitHub`}
                                title="查看 GitHub"
                              >
                                <Github size={13} />
                              </a>
                            )}
                            {p.demo && (
                              <a
                                href={p.demo}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => {
                                  // 卡片本体绑了 click 开弹窗，这里阻断冒泡，只跳转
                                  e.stopPropagation()
                                }}
                                onPointerDown={(e) => e.stopPropagation()}
                                draggable={false}
                                className="inline-flex shrink-0 items-center gap-1 rounded-full border-1.5 border-ink bg-lime px-3 py-1 text-[11.5px] font-semibold text-ink shadow-hard-sm transition hover:-translate-y-0.5 hover:shadow-hard active:translate-y-0"
                                aria-label={`立即体验 ${p.title}`}
                              >
                                立即体验
                                <ArrowUpRight size={12} />
                              </a>
                            )}
                          </div>
                        </div>
                        <p className="mt-2 line-clamp-3 text-[12.5px] leading-relaxed text-ink/60">{p.summary}</p>

                        <div className="mt-5 grid grid-cols-3 gap-3">
                          {p.metrics.slice(0, 3).map((m) => (
                            <div key={m.label}>
                              <p className="break-words text-[clamp(16px,2vw,22px)] font-extrabold leading-tight text-coral">{m.value}</p>
                              <span className="mt-1 block h-[3px] w-6 rounded-full" style={{ background: p.accent }} />
                              <p className="mt-1 truncate font-mono text-[9px] tracking-wide text-ink/45">{m.label}</p>
                            </div>
                          ))}
                        </div>

                        <div className="mt-5 flex flex-wrap gap-1.5">
                          {p.tags.slice(0, 3).map((t) => (
                            <span key={t} className="rounded-full border border-ink/12 bg-cream/50 px-2 py-0.5 font-mono text-[9.5px] text-ink/60">
                              {t}
                            </span>
                          ))}
                        </div>

                        <div className="mt-5 flex items-center justify-between gap-2 border-t border-ink/10 pt-4">
                          <span className="font-mono text-[9px] tracking-wide text-ink/45">{p.period}</span>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] tracking-[0.14em] text-coral">
                            ONLINE · {p.category} <ArrowUpRight size={12} />
                          </span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                </div>
              )
            })}
          </div>
        </div>

        {/* 移动端指示点 */}
        <div className="relative mt-2 flex items-center justify-center gap-1.5 py-3 sm:hidden">
          {list.map((item, i) => (
            <button key={item.id} onClick={() => go(i)} className="py-2" aria-label={`切换到 ${item.title}`}>
              <span className={cn('block h-1.5 rounded-full transition-all duration-300', i === index ? 'w-6 bg-lime' : 'w-1.5 bg-ink/25')} />
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

/* --------------------------------- skills --------------------------------- */
/** 参照「运行时能力栈」设计：左侧叙事 + 技术栈 + FOCUS/NOW，右侧可展开的能力模块列表。
 *  颜色一律走主题 CSS 变量（colorMap / tailwind 主题类），5 套主题自动适配。 */
function SkillsBento() {
  const [openKey, setOpenKey] = useState<string | null>(null)
  const reduce = usePrefersReducedMotion()

  return (
    <section id="skills" className="scroll-mt-28">
      <SectionHead
        index="01"
        title="技能图谱"
        en="MODULES"
        desc="不是罗列关键词，是每个方向都有一两个能拿出来的结果。"
        action={<span className="font-mono text-[9.5px] tracking-[0.14em] text-ink/45">点击模块展开，查看我实际在用的能力 →</span>}
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-12">
        {/* 左：一句话能力回路 + 技术栈标签墙 + FOCUS/NOW */}
        <div className="min-w-0">
          <p className="font-display text-[clamp(24px,3.4vw,36px)] font-extrabold leading-[1.22]">
            一套从<span className="marker">模型原理</span>
            <br />
            到<span className="text-coral">交付上线</span>的完整回路。
          </p>

          <div className="mt-6 flex flex-wrap gap-1.5">
            {techStack.map((t) => (
              <span
                key={t}
                className="tech-chip rounded-md border border-ink/20 bg-cream px-2.5 py-1 font-mono text-[10.5px] text-ink/70"
              >
                <span className="relative z-10">{t}</span>
              </span>
            ))}
          </div>

          <p className="mt-4 flex items-center gap-2 font-mono text-[9px] tracking-[0.14em] text-ink/40">
            <span className="h-1.5 w-1.5 animate-blink rounded-full bg-lime ring-1 ring-ink/20" />
            持续迭代中 · last update 2026.10
          </p>

          {/* FOCUS/NOW 面板：移动端隐藏，电脑端保留 */}
          <div className="mt-7 hidden overflow-hidden rounded-2xl border-1.5 border-ink bg-cream shadow-hard-sm lg:block">
            <div className="flex items-center justify-between border-b border-ink/12 bg-sand/70 px-4 py-2.5">
              <span className="font-mono text-[9.5px] tracking-[0.2em] text-ink/55">FOCUS / NOW</span>
              <span className="font-mono text-[9.5px] tracking-[0.2em] text-ink/40">{pad2(focusNow.length)} ITEMS</span>
            </div>
            {focusNow.map((f, i) => (
              <div key={f.title} className={cn('flex items-center gap-3 px-4 py-3 transition-colors hover:bg-lime/25', i > 0 && 'border-t border-ink/10')}>
                <span className="shrink-0 font-mono text-[10px] font-bold text-coral">{pad2(i + 1)}</span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-extrabold">{f.title}</span>
                <span className="shrink-0 font-mono text-[9.5px] tracking-wide text-ink/45">{f.meta}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 右：能力模块手风琴，展开后看描述 / 关键词 / 可验证结果。
            移动端整块隐藏（含底部「看结果落在哪」引导语），电脑端保留。 */}
        <div className="hidden min-w-0 border-t border-ink/12 lg:block">
          {skillGroups.map((s, i) => {
            const color = colorMap[s.color]
            const isOpen = openKey === s.key
            return (
              <div key={s.key} className="border-b border-ink/12">
                <button
                  onClick={() => setOpenKey(isOpen ? null : s.key)}
                  aria-expanded={isOpen}
                  className="skill-row group relative flex w-full items-center gap-3 overflow-hidden py-4 text-left"
                  style={{ '--row-color': color } as CSSProperties}
                >
                  <span className={cn('skill-index w-6 shrink-0 font-mono text-[10px] transition-colors', isOpen ? 'text-ink/60' : 'text-ink/35 group-hover:text-ink/60')}>
                    {pad2(i + 1)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="skill-title block text-[clamp(15px,1.8vw,18px)] font-extrabold leading-tight transition-colors" style={isOpen ? { color } : undefined}>
                      {s.title}
                    </span>
                    <span className="skill-kw mt-1 block truncate font-mono text-[9.5px] tracking-[0.1em] text-ink/45">{(s.keywords ?? []).slice(0, 3).join(' · ')}</span>
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={reduce ? { duration: 0 } : { duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="pb-5 pl-9 pr-1">
                        <p className="text-[12.5px] leading-relaxed text-ink-soft">{s.summary}</p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {(s.keywords ?? []).map((k) => (
                            <span
                              key={k}
                              className="rounded-md border px-2 py-0.5 font-mono text-[9.5px] font-medium"
                              style={{
                                borderColor: `color-mix(in srgb, ${color} 55%, transparent)`,
                                color: `color-mix(in srgb, ${color} 75%, rgb(var(--c-ink)))`,
                                background: `color-mix(in srgb, ${color} 12%, transparent)`,
                              }}
                            >
                              {k}
                            </span>
                          ))}
                        </div>
                        <div className="mt-3.5 space-y-1.5 border-t border-dashed border-ink/15 pt-3">
                          {s.proofs.map((p) => (
                            <div key={p.label} className="flex items-baseline justify-between gap-3">
                              <span className="min-w-0 truncate text-[11px] text-ink/60">{p.label}</span>
                              <span className="shrink-0 font-display text-[13.5px] font-extrabold leading-none" style={{ color: `color-mix(in srgb, ${color} 70%, rgb(var(--c-ink)))` }}>
                                {p.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}

          <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[9px] tracking-[0.12em] text-ink/40">
            每一条结果都能在下面的项目、简历或论文里找到出处
            <a href="#projects" className="inline-flex min-h-[24px] items-center gap-1 rounded-full px-1.5 text-ink/55 transition hover:bg-lime/25 hover:text-ink">
              看结果落在哪 <ArrowDownRight size={11} />
            </a>
          </p>
        </div>
      </div>
    </section>
  )
}

/* --------------------------------- honors --------------------------------- */
const SCENE_BG_INTERVAL = 6400

/** 从「现场瞬间」里随机取图：先预加载下一张再切换，避免换图时闪白 */
function useRandomSceneShot(active = true) {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * matchShots.length))
  const indexRef = useRef(index)

  useEffect(() => {
    if (!active) return
    let disposed = false
    let preloading: HTMLImageElement | null = null
    const timer = window.setInterval(() => {
      const cur = indexRef.current
      let next = Math.floor(Math.random() * matchShots.length)
      if (next === cur) next = (next + 1) % matchShots.length
      const commit = () => {
        if (disposed) return
        indexRef.current = next
        setIndex(next)
      }
      const candidate = matchShots[next]
      if (!candidate?.image) {
        commit()
        return
      }
      preloading = new Image()
      preloading.onload = commit
      preloading.onerror = commit
      preloading.src = candidate.image
    }, SCENE_BG_INTERVAL)
    return () => {
      disposed = true
      window.clearInterval(timer)
      if (preloading) {
        preloading.onload = null
        preloading.onerror = null
      }
    }
  }, [active])

  return matchShots[index]
}

function SceneBackdrop({ shot, reduce }: { shot: SceneShot; reduce: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <AnimatePresence initial={false}>
        <motion.img
          key={shot.id}
          src={shot.image}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
          initial={{ opacity: 0, scale: reduce ? 1 : 1.08 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 1.2, ease: 'easeOut' }}
        />
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/78 to-ink/50" />
    </div>
  )
}

/**
 * 黑客松金句卡：桌面端用「现场瞬间」实拍照片做背景，每隔几秒随机切换一张，
 * 照片上压深色渐变保证金句可读；移动端保持原来的 lime 纯色卡面。
 */
function HackathonCard() {
  const reduce = usePrefersReducedMotion()
  const [desktop, setDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches,
  )

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => setDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const shot = useRandomSceneShot(desktop && !reduce)
  const showPhoto = desktop && !!shot?.image

  return (
    <div className="relative flex flex-col justify-center overflow-hidden rounded-2xl border-1.5 border-ink bg-lime p-5">
      {showPhoto && <SceneBackdrop shot={shot} reduce={reduce} />}
      <div className="relative">
        <Quote size={22} className={showPhoto ? 'text-lime' : 'text-ink'} />
        <p className={cn('mt-2 font-display text-[19px] font-extrabold leading-snug', showPhoto && 'text-paper')}>
          黑客松不是比赛，
          <br />
          是 48 小时的
          <br />
          真实产品课。
        </p>
        <p className={cn('mt-3 text-[11px] leading-relaxed', showPhoto ? 'text-paper/75' : 'text-ink/60')}>
          {figures.finals2026} 场决赛、5 次上台路演、3 个评委追问：你的付费模型怎么走通？
        </p>
      </div>
      <div className={cn('absolute -bottom-3 -right-2 font-display text-[64px] font-extrabold', showPhoto ? 'text-paper/15' : 'text-ink/10')}>
        2026
      </div>
    </div>
  )
}

const annualRecord = [
  { value: figures.hackathonOnsite2026, suffix: '场', label: '黑客松现场' },
  { value: 9, suffix: '项', label: '国奖' },
  { value: 15, suffix: '项', label: '省奖' },
  { value: 10, suffix: 'w+', label: '奖金' },
]

/** 年度战绩卡：深色底 + 「现场瞬间」随机照片背景 + 计数动画 */
function AnnualRecordCard() {
  const reduce = usePrefersReducedMotion()
  const shot = useRandomSceneShot(!reduce)

  return (
    <div className="relative flex flex-col overflow-hidden rounded-2xl border-1.5 border-ink bg-ink p-5 text-paper">
      {shot?.image && <SceneBackdrop shot={shot} reduce={reduce} />}
      <div className="relative flex flex-1 flex-col justify-center">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[9px] tracking-[0.2em] text-lime">ANNUAL RECORD · 2026</p>
          <Trophy size={13} className="text-lime" />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4">
          {annualRecord.map((r) => (
            <div key={r.label}>
              <div className="flex items-baseline gap-0.5 font-display text-[26px] font-extrabold leading-none text-lime">
                <CountUp to={r.value} />
                <span className="text-[13px] font-semibold">{r.suffix}</span>
              </div>
              <p className="mt-1 text-[11px] text-paper/70">{r.label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function Honors() {
  const [filter, setFilter] = useState('all')
  const reduce = usePrefersReducedMotion()
  const filters = ['all', '国赛', '省赛', '黑客松', '决赛', '实践']
  const shown = filter === 'all' ? awards.slice(0, 7) : awards.filter((a) => a.type === filter)

  return (
    <section id="awards" className="scroll-mt-28">
      <SectionHead
        index="03"
        title="竞赛荣誉"
        en="AWARDS"
        desc={`2026 年跑了 ${figures.hackathonOnsite2026} 场黑客松，${figures.finals2026} 次进决赛。奖项放在这里，作品在上面。`}
      />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="order-2 min-w-0 lg:order-2 lg:col-span-8">
          {/* 轻量分段控件：按类型筛选 */}
          <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="奖项筛选">
            {filters.map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={cn(
                  'inline-flex min-h-[32px] items-center rounded-full border px-3 text-[11.5px] font-medium transition-colors',
                  filter === f ? 'border-ink bg-lime text-ink' : 'border-ink/15 bg-paper text-ink/55 hover:border-ink/40 hover:text-ink',
                )}
              >
                {f === 'all' ? '全部' : f}
              </button>
            ))}
          </div>
          <div className="overflow-hidden rounded-2xl border-1.5 border-ink bg-cream">
            <AnimatePresence mode="popLayout" initial={false}>
              {shown.map((a, i) => (
                <motion.div
                  key={a.name}
                  layout={!reduce}
                  initial={{ opacity: 0, y: reduce ? 0 : 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.24, ease: 'easeOut' }}
                  className={cn(
                    'group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-lime/30',
                    i !== 0 && 'border-t border-ink/10',
                  )}
                >
                  <span className="w-9 shrink-0 font-mono text-[9.5px] text-ink/35 transition group-hover:text-ink/60">{a.year}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-medium">{a.name}</span>
                    <span className="mt-0.5 block text-[10.5px] text-ink/45">{a.rank}</span>
                  </span>
                  <span className="hidden shrink-0 rounded-full border border-ink/20 px-2 py-0.5 font-mono text-[9px] text-ink/50 transition group-hover:border-ink group-hover:bg-ink group-hover:text-lime sm:block">
                    {a.type}
                  </span>
                  <ArrowUpRight size={13} className="shrink-0 text-ink/20 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink" />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>

        <div className="order-1 lg:order-1 lg:col-span-4">
          {/* 两卡等高：左侧栏总高由右侧奖项列表撑开，1fr/1fr 均分避免一高一矮 */}
          <div className="grid h-full grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-2.5">
            <AnnualRecordCard />
            <HackathonCard />
          </div>
        </div>
      </div>

      <div className="mt-6">
        <CertificateGallery />
      </div>
    </section>
  )
}

/* ------------------------------ scene snapshots ----------------------------- */
const shotMotifs = ['orbit', 'wave', 'rings', 'bars', 'stack', 'grid'] as const
const shotRotations = [-1.4, 1.2, -0.8, 1.6, -1.1, 0.9]

type SceneShot = {
  id: string
  kind: string
  caption: string
  meta: string
  label: string
  accent: string
  motif: (typeof shotMotifs)[number]
  to: string
  rotate: number
  /** 真实照片 URL（缩略图）。有值时卡片渲染真实图片，否则回退到程序化 Plate */
  image?: string
  /** 点击卡片打开的原始大图 URL（缺省则用 to 站内跳转） */
  full?: string
  /** 对应朋友圈帖子 id，灯箱里可跳转到原帖 */
  momentId?: string
}

/** 复用朋友圈数据：上方一排向左滚动 */
const momentShots: SceneShot[] = moments.map((m, i) => ({
  id: `snap-${m.id}`,
  kind: '朋友圈',
  caption: m.text,
  meta: [m.time, m.place].filter(Boolean).join(' · '),
  label: m.media[0]?.label ?? 'moment-log',
  accent: m.accent,
  motif: shotMotifs[i % shotMotifs.length],
  to: '/life/moments',
  rotate: shotRotations[i % shotRotations.length],
}))

/** 复用旅拍数据：下方一排向右滚动 */
const tripShots: SceneShot[] = trips.slice(0, 7).map((t, i) => ({
  id: `trip-${t.id}`,
  kind: t.tag,
  caption: t.note,
  meta: `${t.city} · ${t.date}`,
  label: `${t.city} / ${t.spot.split(' · ')[0]}`,
  accent: t.color,
  motif: shotMotifs[(i + 3) % shotMotifs.length],
  to: '/life/travel',
  rotate: shotRotations[(i + 2) % shotRotations.length],
}))

/**
 * 比赛现场实拍：来自 public/images/比赛 的 29 张照片。
 * 图片已在构建期压成 480×360 的 webp 缩略图（public/images/match/match-01..29.webp），
 * 原图保留在比赛目录供灯箱点开查看，避免首页一次拉几十 MB。
 */
const matchCaptions = [
  '路演现场，把项目讲给评委听',
  '决赛展台前的一张留影',
  '最佳实践奖 · 团队合影',
  'Demo Day 的蓝色大屏',
  'XI-HACK 2026，开物成器',
  '凌晨还在改最后一版 PPT',
  '拿到参赛证的那一刻',
  '和队友在展区合影',
  '评审提问环节',
  '路演候场',
  '获奖公示墙',
  '赛场外的合影',
  '演示 specimen 的展台',
  '拿到奖杯的瞬间',
  '团队讨论方案',
  '决赛现场的观众席',
  '签到处打卡',
  '赛场外的城市一角',
  '和同频的人同框',
  '颁奖典礼',
  '赛后复盘',
  '展台前的完整留影',
  '现场速记',
  '黑客松的最后一个夜晚',
  '拿到名次的朋友圈',
  '赛道展板的细节',
  '赛场清晨',
  '答辩现场',
  '收官合影',
]
const matchOriginals = [
  '0.png', '1.png', '20260124-155819.jpg', '20260124-155837.jpg',
  'Snipaste_2026-11-17_22-06-04.png', 'Snipaste_2026-11-17_22-06-54.png', 'Snipaste_2026-11-17_22-13-09.png',
  'Snipaste_2026-11-17_22-29-50.png', 'Snipaste_2026-11-17_22-29-57.png', 'Snipaste_2026-11-17_22-33-55.png',
  'Snipaste_2026-11-17_22-34-08.png', 'Snipaste_2026-11-17_22-34-23.png', 'Snipaste_2026-11-17_22-34-36.png',
  'Snipaste_2026-11-17_22-34-47.png', 'Snipaste_2026-11-17_22-35-32.png', 'Snipaste_2026-11-17_22-35-38.png',
  'Snipaste_2026-11-17_22-40-55.png', 'Snipaste_2026-11-17_22-41-01.png', 'Snipaste_2026-11-17_22-41-20.png',
  'Snipaste_2026-11-17_22-42-52.png', 'Snipaste_2026-11-17_22-43-09.png', 'Snipaste_2026-11-17_22-44-45.png',
  'Snipaste_2026-11-17_22-49-37.png',
  '微信图片_2026-11-17_221830_110.jpg', '微信图片_2026-11-17_223343_421.jpg', '微信图片_2026-11-17_223551_473.jpg',
  '微信图片_2026-11-17_224032_903.jpg', '微信图片_2026-11-17_224211_452.jpg', '微信图片_2026-11-17_224840_371.jpg',
]
/**
 * 每张比赛图归属的朋友圈帖子编号（01–10），与 server/data/content.json 中
 * moment-match-01..10 一一对应。灯箱里据此跳到「这条图所在的朋友圈原帖」。
 * 同一帖的三张图指向同一个 momentId；#03 作为高光在收官帖复用，仍归 04。
 */
const matchPostOf = [
  '01', '01', '04', '03', '04', '05', '01', '02', '02', '03',
  '05', '06', '06', '04', '07', '09', '07', '08', '05', '02',
  '03', '08', '09', '10', '06', '08', '10', '09', '07',
]
const matchShots: SceneShot[] = Array.from({ length: 29 }, (_, i) => {
  const n = String(i + 1).padStart(2, '0')
  return {
    id: `match-${n}`,
    kind: '比赛现场',
    caption: matchCaptions[i] ?? '比赛现场',
    meta: '2026 · 黑客松与竞赛',
    label: `SNAP ${n} / 29`,
    accent: 'rgb(var(--c-blue))',
    motif: shotMotifs[i % shotMotifs.length],
    to: '/life/moments',
    rotate: shotRotations[i % shotRotations.length],
    image: `/images/match/match-${n}.webp`,
    full: `/images/比赛/${matchOriginals[i]}`,
    momentId: `moment-match-${matchPostOf[i]}`,
  }
})
/** 29 张比赛图拆成三行轮播（10 / 10 / 9），让它们分布在不同行，而不是挤在一行 */
const matchRows = [matchShots.slice(0, 10), matchShots.slice(10, 20), matchShots.slice(20)]

/** 有真实照片时渲染图片，加载失败回退到程序化 Plate，任何坏图都不会出现空白块 */
function ScenePhoto({ shot }: { shot: SceneShot }) {
  const [failed, setFailed] = useState(false)
  if (!shot.image || failed) {
    return <Plate motif={shot.motif} accent={shot.accent} className="absolute inset-0" />
  }
  return (
    <img
      src={shot.image}
      alt={shot.caption}
      width={480}
      height={360}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="absolute inset-0 h-full w-full object-cover"
    />
  )
}

function ShotCard({ shot, duplicate = false, onOpen }: { shot: SceneShot; duplicate?: boolean; onOpen?: (s: SceneShot) => void }) {
  const cardClass = 'flex w-[206px] shrink-0 flex-col rounded-[16px] border-1.5 border-ink bg-cream p-2 shadow-hard-sm sm:w-[236px]'

  const content = (
    <>
      <div className="relative aspect-[4/3] overflow-hidden rounded-[11px] border border-ink/15">
        <ScenePhoto shot={shot} />
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/20 via-transparent to-transparent" />
      </div>
      <div className="px-1 pb-0.5 pt-2">
        <p className="line-clamp-2 text-[11px] leading-snug text-ink/75">{shot.caption}</p>
        <p className="mt-1 flex items-center gap-1 font-mono text-[8.5px] tracking-wide text-ink/40">
          <MapPin size={8} className="shrink-0" />
          <span className="truncate">{shot.meta}</span>
        </p>
      </div>
    </>
  )

  // openable = 有原图的比赛照片，整张卡片（含动画副本）都可点开大图灯箱；
  // 动画副本只是无缝循环的视觉拷贝，同样可点，避免鼠标移上去点击穿透“没反应”。
  const openable = !!shot.full && !!onOpen
  const sharedClass = cn(
    cardClass,
    'group text-left transition-all duration-300 hover:-translate-y-1 hover:shadow-hard focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
  )
  const style = { rotate: `${shot.rotate}deg` }

  if (openable) {
    return (
      <button
        type="button"
        onClick={() => onOpen!(shot)}
        aria-label={`${shot.kind}：${shot.caption}（点击查看大图）`}
        aria-hidden={duplicate || undefined}
        tabIndex={duplicate ? -1 : undefined}
        className={sharedClass}
        style={style}
      >
        {content}
      </button>
    )
  }

  if (duplicate) {
    return (
      <div aria-hidden className={cn(cardClass, 'pointer-events-none')} style={style}>
        {content}
      </div>
    )
  }

  return (
    <Link
      to={shot.to}
      aria-label={`${shot.kind}：${shot.caption}`}
      className={sharedClass}
      style={style}
    >
      {content}
    </Link>
  )
}

function SceneRow({
  shots,
  reverse = false,
  speed = 50,
  label,
  onOpen,
}: {
  shots: SceneShot[]
  reverse?: boolean
  speed?: number
  label: string
  onOpen?: (s: SceneShot) => void
}) {
  return (
    <div className="group relative overflow-hidden py-1" data-marquee role="group" aria-label={label}>
      <div
        className="flex w-max animate-marquee group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused]"
        style={{ animationDuration: `${speed}s`, animationDirection: reverse ? 'reverse' : 'normal' }}
      >
        <div className="flex shrink-0 gap-3 pr-3">
          {shots.map((s) => (
            <ShotCard key={s.id} shot={s} onOpen={onOpen} />
          ))}
        </div>
        <div className="flex shrink-0 gap-3 pr-3">
          {shots.map((s) => (
            <ShotCard key={`dup-${s.id}`} shot={s} duplicate />
          ))}
        </div>
      </div>
      <span className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-paper to-transparent sm:w-16" />
      <span className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-paper to-transparent sm:w-16" />
    </div>
  )
}

function SceneWall() {
  const [active, setActive] = useState<SceneShot | null>(null)
  const [imgLoaded, setImgLoaded] = useState(false)
  const thumbRef = useRef<HTMLDivElement>(null)
  const openShot = (s: SceneShot) => { setImgLoaded(false); setActive(s) }
  const goTo = (s: SceneShot) => { setImgLoaded(false); setActive(s) }
  const step = (dir: 1 | -1) => {
    setImgLoaded(false)
    setActive((cur) => {
      if (!cur) return cur
      const idx = matchShots.findIndex((m) => m.id === cur.id)
      if (idx < 0) return cur
      return matchShots[(idx + dir + matchShots.length) % matchShots.length]
    })
  }
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') step(1)
      if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  // 灯箱打开时，缩略图导航条自动把当前图滚到可见区
  useEffect(() => {
    if (!active || !thumbRef.current) return
    const idx = matchShots.findIndex((m) => m.id === active.id)
    const el = thumbRef.current.children[idx] as HTMLElement | undefined
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  }, [active])

  const activeIdx = active ? matchShots.findIndex((m) => m.id === active.id) : -1
  // 灯箱主图优先用已登记的 960px webp 中图（KB 级、秒开），完整原图通过「查看原图」按钮在新窗口打开
  const fullMedia = active?.full ? lookupMedia(active.full) : null

  return (
    <section id="scenes" className="scroll-mt-28">

      <SectionHead
        title="现场瞬间"
        en="SNAP SHOTS"
        desc="手机相册里没整理的那些：凌晨的实验室、决赛的展台、路过的落日。"
        action={
          <div className="flex flex-wrap items-center gap-2 font-mono text-[9px] tracking-[0.14em] text-ink/40">
            <span className="flex items-center gap-1">
              <ArrowRight size={11} className="-scale-x-100" /> 朋友圈
            </span>
            <span className="h-3 w-px bg-ink/15" />
            <span className="flex items-center gap-1">
              <ArrowRight size={11} /> 旅拍
            </span>
            <Link to="/life/moments" className="ml-1 inline-flex min-h-[32px] items-center rounded-full px-2 text-ink/55 transition hover:bg-lime/25 hover:text-ink">
              进入生活频道 →
            </Link>
          </div>
        }
      />
      <div className="space-y-2.5">
        {/* 比赛现场实拍：public/images/比赛 下 29 张，拆成三行分布展示，点击查看原图大图 */}
        <SceneRow shots={matchRows[0]} label="比赛现场 · 第一排，向左连续滚动" speed={90} onOpen={openShot} />
        <SceneRow shots={matchRows[1]} label="比赛现场 · 第二排，向右连续滚动" speed={100} reverse onOpen={openShot} />
        <SceneRow shots={matchRows[2]} label="比赛现场 · 第三排，向左连续滚动" speed={82} onOpen={openShot} />
      </div>

      {/* 比赛照片大图灯箱：缩略图模糊底 → 原图淡入，配左右切换 / 缩略图导航 / 原帖跳转 */}
      <Modal open={!!active} onClose={() => setActive(null)} bare className="max-w-5xl">
        {active && (
          <div className="overflow-hidden rounded-[20px] bg-cream">
            {/* 顶栏（右侧 pr-12 给 Modal 的关闭按钮留位） */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 px-4 py-3 pr-14 sm:px-5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-1.5 border-ink bg-lime">
                  <Camera size={15} />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-mono text-[9px] tracking-[0.2em] text-ink/45">
                    比赛现场 · {active.label}
                    <span className="rounded-full border border-ink/15 px-1.5 py-0.5 tabular-nums tracking-normal text-ink/55">
                      {activeIdx + 1} / {matchShots.length}
                    </span>
                  </div>
                  <h3 className="truncate text-sm font-extrabold leading-tight sm:text-base">{active.caption}</h3>
                </div>
              </div>
            </div>

            {/* 主图区：深色底衬 + 缩略图模糊占位 */}
            <div className="relative flex min-h-[240px] items-center justify-center bg-ink/[0.06] px-2 py-4 sm:px-6 sm:py-5">
              <img
                src={active.image ?? active.full}
                alt=""
                aria-hidden
                className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-xl"
              />
              <img
                key={active.id}
                src={fullMedia?.src ?? active.full ?? active.image}
                alt={active.caption}
                onLoad={() => setImgLoaded(true)}
                onError={(e) => { e.currentTarget.src = active.image ?? ''; setImgLoaded(true) }}
                className={cn(
                  'relative max-h-[52vh] w-auto rounded-xl border border-ink/15 object-contain shadow-hard transition-all duration-500',
                  imgLoaded ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
                )}
              />
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="上一张"
                className="absolute left-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border-1.5 border-ink bg-cream/90 shadow-hard-sm transition hover:-translate-x-0.5 hover:bg-lime active:scale-95 sm:h-11 sm:w-11"
              >
                <ArrowLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label="下一张"
                className="absolute right-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border-1.5 border-ink bg-cream/90 shadow-hard-sm transition hover:translate-x-0.5 hover:bg-lime active:scale-95 sm:h-11 sm:w-11"
              >
                <ArrowRight size={18} />
              </button>
            </div>

            {/* 缩略图导航条 */}
            <div className="border-t border-ink/10 px-3 py-3 sm:px-5">
              <div ref={thumbRef} className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
                {matchShots.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => goTo(s)}
                    aria-label={`查看第 ${i + 1} 张：${s.caption}`}
                    className={cn(
                      'relative h-12 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition-all sm:h-14 sm:w-20',
                      s.id === active.id ? 'border-ink opacity-100' : 'border-transparent opacity-55 hover:opacity-100',
                    )}
                  >
                    <img src={s.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                    {s.id === active.id && <span className="absolute inset-x-0 bottom-0 h-1 bg-lime" />}
                  </button>
                ))}
              </div>
            </div>

            {/* 底栏：操作 + 提示 */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 bg-paper/60 px-4 py-3 sm:px-5">
              <p className="font-mono text-[9.5px] tracking-wide text-ink/45">
                {active.meta} · ← → 切换 · ESC 关闭
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {active.full && (
                  <a
                    href={active.full}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border-1.5 border-ink bg-cream px-3.5 py-1.5 font-mono text-[10px] font-bold tracking-wide transition hover:-translate-y-0.5 hover:shadow-hard-sm active:translate-y-0"
                  >
                    查看原图 <ArrowUpRight size={13} />
                  </a>
                )}
                {active.momentId && (
                  <Link
                    to={`/life/moments?post=${active.momentId}`}
                    className="inline-flex items-center gap-1.5 rounded-full border-1.5 border-ink bg-lime px-3.5 py-1.5 font-mono text-[10px] font-bold tracking-wide transition hover:-translate-y-0.5 hover:shadow-hard-sm active:translate-y-0"
                  >
                    查看朋友圈原帖 <ArrowUpRight size={13} />
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </section>
  )
}

/* ------------------------------- life teaser ------------------------------- */
function LifeTeaser() {
  const blocks = [
    { to: '/life/moments', title: '朋友圈', desc: '项目的坑、比赛的现场、路上的风景。', color: 'rgb(var(--c-lime))', icon: MessageCircle, tag: '默认入口' },
    { to: '/life/travel', title: '旅拍相册', desc: '地图上钉了 11 个点，每个都有故事。', color: 'rgb(var(--c-sky))', icon: MapPin, tag: '11 座城市' },
    { to: '/life/love', title: '恋爱记录', desc: '期待遇见心动的TA~', color: 'rgb(var(--c-rose))', icon: Heart, tag: '期待遇见~' },
    { to: '/life/music', title: '音乐盒', desc: '写代码时在听什么，都在这。', color: 'rgb(var(--c-coral))', icon: Music, tag: '6 张歌单' },
  ]
  return (
    <section>
      <SectionHead index="04" title="生活切片" en="OFF SCREEN" desc="工作之外的那部分，才让这个网站像个人。" action={<Link to="/life/moments" className="inline-flex min-h-[32px] items-center rounded-full px-2 font-mono text-[10px] tracking-widest text-ink/45 transition hover:bg-lime/25 hover:text-ink">进入生活频道 →</Link>} />
      {/* 移动端一行 2 个：四张卡在一屏内就能扫完 */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {blocks.map((b, i) => {
          const Icon = b.icon
          return (
            <Reveal key={b.to} delay={i * 0.06}>
              <Link
                to={b.to}
                className="group relative flex h-full flex-col overflow-hidden rounded-2xl border-1.5 border-ink bg-cream p-3.5 transition-all duration-300 hover:-translate-y-1 hover:shadow-hard sm:p-5"
              >
                <div
                  className="absolute -right-6 -top-6 h-16 w-16 rounded-full border-1.5 border-ink/20 transition-transform duration-500 group-hover:scale-125 sm:-right-8 sm:-top-8 sm:h-24 sm:w-24"
                  style={{ background: b.color }}
                />
                <div className="relative flex items-center justify-between gap-1">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-1.5 border-ink bg-paper sm:h-9 sm:w-9">
                    <Icon size={15} />
                  </span>
                  <span className="min-w-0 truncate font-mono text-[8px] tracking-wide text-ink/40 sm:text-[9px] sm:tracking-widest">
                    {b.tag}
                  </span>
                </div>
                <h3 className="relative mt-2.5 text-[13.5px] font-extrabold sm:mt-4 sm:text-[17px]">{b.title}</h3>
                <p className="relative mt-1 text-[10px] leading-relaxed text-ink/50 sm:mt-1.5 sm:text-[11.5px]">{b.desc}</p>
                <span className="relative mt-2.5 inline-flex items-center gap-1 font-mono text-[9px] tracking-wide text-ink/45 group-hover:text-ink sm:mt-4 sm:text-[9.5px] sm:tracking-widest">
                  去看看 <ArrowUpRight size={11} className="transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </span>
              </Link>
            </Reveal>
          )
        })}
      </div>

      {/* hobbies + latest articles */}
      <div className="mt-3 grid gap-3 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <div className="relative h-full overflow-hidden rounded-2xl border-1.5 border-ink grid-paper bg-paper p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-extrabold">兴趣爱好</h3>
              <span className="font-hand text-[16px] text-ink/45">周末去哪儿</span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {hobbies.map((h, i) => (
                <HobbyCard key={h.title} hobby={h} index={i} />
              ))}
            </div>
          </div>
        </div>

        <div className="min-w-0 lg:col-span-7">
          <div className="h-full rounded-2xl border-1.5 border-ink bg-cream p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-[15px] font-extrabold">
                <BookOpen size={15} /> 最近更新
              </h3>
              <Link to="/learn" className="flex items-center gap-1 font-mono text-[9.5px] tracking-widest text-ink/45 hover:text-ink">
                知识库 <ArrowRight size={11} />
              </Link>
            </div>
            <div className="mt-3">
              {articleMeta.slice(0, 4).map((a, i) => (
                <Link
                  key={a.id}
                  to={`/learn/${a.id}`}
                  className={cn('group flex items-center gap-3 py-2.5 transition-colors hover:bg-lime/20', i !== 0 && 'border-t border-dashed border-ink/12')}
                >
                  <span className="font-mono text-[9px] text-ink/30">0{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-medium group-hover:underline">{a.title}</span>
                    <span className="mt-0.5 flex items-center gap-2 font-mono text-[9px] text-ink/40">
                      <span>{a.date}</span>
                      <span className="h-0.5 w-0.5 rounded-full bg-ink/30" />
                      <span>{a.readMin} min</span>
                      <span className="hidden sm:inline">· {a.category}</span>
                    </span>
                  </span>
                  <ArrowUpRight size={13} className="shrink-0 text-ink/25 transition group-hover:text-ink" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------- CTA ----------------------------------- */
function HomeCTA() {
  return (
    <section id="contact" className="relative mt-16 scroll-mt-28 overflow-hidden rounded-[26px] border-1.5 border-ink bg-ink px-6 py-10 text-paper sm:px-10">
      <div className="absolute inset-0 halftone opacity-[0.15]" />
      <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-lime/20 blur-2xl" />
      <div className="relative flex flex-col gap-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="sm:pl-6 lg:pl-12">
          <p className="font-mono text-[9.5px] tracking-[0.22em] text-lime">NEXT STEP</p>
          <h2 className="contact-headline mt-3 max-w-xl text-[clamp(30px,5vw,56px)] leading-[1.05]">
            把 <span className="contact-agent">Agent</span> 做成产品，
            <br />
            把产品做成<span className="contact-accent">事业</span>。
          </h2>
          <p className="mt-4 max-w-lg text-[13px] leading-relaxed text-paper/60">
            如果你也在做 AI 和产品，或者正缺一个把想法拧成「能跑的东西」的人——欢迎来聊~项目合作、技术交流、内推互推、深夜一起 debug！让我们从一句 hi 开始。
          </p>
        </div>
        {/* 幸运盲盒：替换原邮件 / 简历 / 弹幕墙三条链接，与弹窗第一界面同款，点击原地翻转 */}
        <div className="w-full shrink-0 sm:mr-8 sm:w-[320px]">
          <BlindBox />
        </div>
      </div>
      <div className="relative mt-8 flex items-center gap-3 border-t border-paper/15 pt-4 font-mono text-[9.5px] text-paper/40">
        <span>WYX.SPACE</span>
        <span className="h-px flex-1 bg-paper/15" />
        <span>UPDATED 2026.10.29</span>
      </div>
    </section>
  )
}

/* ---------------------------------- page ---------------------------------- */
export default function Home() {
  const [activeProject, setActiveProject] = useState<Project | null>(null)
  const [connectOpen, setConnectOpen] = useState(false)
  const [scenePanelOpen, setScenePanelOpen] = useState(false)
  const [roomThemeOpen, setRoomThemeOpen] = useState(false)
  const [roomNight, setRoomNight] = useState(false)
  // 主题弹窗在桌面端位于右上角，不会压住左侧首屏文案；只有移动端需要让它淡出避让
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches)

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => setIsDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // 3D 房间内容面板 / 主题弹窗开合时，自动隐藏 / 恢复首页浮层文案。
  // 主题弹窗在 iframe 内部，父层文案必须一起淡出，否则会盖在弹窗上面。
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'room:panel') setScenePanelOpen(!!e.data.open)
      // iframe 里的白天 / 夜晚切换：3D 首屏文案要跟着换深浅，否则夜间深色字糊在夜空里
      if (e.data?.type === 'room:night') setRoomNight(!!e.data.on)
    }
    const onTheme = (e: Event) => setRoomThemeOpen(Boolean((e as CustomEvent).detail))
    window.addEventListener('message', onMsg)
    window.addEventListener('room:themePanelChange', onTheme)
    return () => {
      window.removeEventListener('message', onMsg)
      window.removeEventListener('room:themePanelChange', onTheme)
    }
  }, [])

  // 兜底：直接读取 3D iframe 的真实昼夜状态。自动切换 / iframe 重载时 postMessage 可能丢失，
  // 仅靠 room:night 会让首屏文案停在白天深色、压在夜空上看不清。这里定时对齐，确保夜间文字为白。
  useEffect(() => {
    const syncNight = () => {
      const frame = document.querySelector<HTMLIFrameElement>('iframe[title^="3D 房间"]')
      try {
        const body = frame?.contentDocument?.body
        if (body) setRoomNight(body.classList.contains('night'))
      } catch {
        /* 跨域兜底：同源正常不会走到这里 */
      }
    }
    syncNight()
    const timer = window.setInterval(syncNight, 800)
    return () => window.clearInterval(timer)
  }, [])
  // 内容面板打开时文案整体淡出；主题弹窗只在移动端避让，桌面端「Hi，我是…」保持显示
  const heroHidden = scenePanelOpen || (roomThemeOpen && !isDesktop)

  useSeo({
    title: '晓叶·欢迎来到我的宇宙！',
    description: 'AI 全栈 / 智能体开发。把想法做成能上线的东西 —— 项目、学习笔记、生活碎片与成长时间轴。',
    path: '/',
    jsonLd: personJsonLd(),
  })

  return (
    <>
      {/* 3D 首屏必须整屏铺满，放在 shell 外面才能拿到完整视口宽度（文字版已下线，只保留 3D） */}
      <Room3D>
        <SceneHero
          onContact={() => {
            // 电脑端：直接跳到首页底部联系区；移动端仍用「交个朋友」卡片
            if (isDesktop) {
              window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
              return
            }
            setConnectOpen(true)
          }}
          panelOpen={heroHidden}
          night={roomNight}
        />
      </Room3D>
      <div className="shell">

        {/* 个人标签跑马灯：整条墨色横幅 + 彩色细镶边，标签像浮在墨带上的彩色贴纸 */}
        <div
          className="relative my-10 mx-[calc(50%_-_50vw)] overflow-hidden border-y-1.5 border-ink bg-ink py-4 text-paper"
          role="group"
          aria-label="个人标签跑马灯"
        >
          {/* 边框层次：外墨线（border）→ 3px 彩带 → 1px 纸色内线 → 墨色主体 */}
          <span className="pointer-events-none absolute inset-x-0 top-0 h-[3px]" style={{ background: marqueeRibbon }} aria-hidden />
          <span className="pointer-events-none absolute inset-x-0 top-[3px] h-px bg-paper/25" aria-hidden />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]" style={{ background: marqueeRibbon }} aria-hidden />
          <span className="pointer-events-none absolute inset-x-0 bottom-[3px] h-px bg-paper/25" aria-hidden />

          <Marquee
            speed={44}
            fill
            itemClassName="gap-3.5 px-2"
            items={funTags.map(({ icon: Icon, text, color }) => (
              <span
                key={text}
                className="inline-flex items-center gap-2 rounded-full border-1.5 border-ink px-4 py-1.5 text-[13px] font-semibold text-ink transition-transform duration-300 ease-out hover:-translate-y-0.5"
                style={{ background: `color-mix(in srgb, ${color} 24%, rgb(var(--c-surface)))` }}
              >
                <Icon
                  size={14}
                  strokeWidth={2.4}
                  style={{ color: `color-mix(in srgb, ${color} 82%, rgb(var(--c-ink)))` }}
                />
                {text}
              </span>
            ))}
          />
          {/* 左右渐隐融进墨色，避开上下镶边 */}
          <span className="pointer-events-none absolute inset-y-[4px] left-0 w-16 bg-gradient-to-r from-ink to-transparent sm:w-24" />
          <span className="pointer-events-none absolute inset-y-[4px] right-0 w-16 bg-gradient-to-l from-ink to-transparent sm:w-24" />
        </div>

        <section className="space-y-14 pb-6">
          <SkillsBento />
          <ProjectCarousel onOpen={setActiveProject} paused={!!activeProject} />
          <Honors />
          <SceneWall />
          <LifeTeaser />
          <HomeCTA />
        </section>

        <ProjectModal project={activeProject} onClose={() => setActiveProject(null)} />

        {/* 交个朋友：首页「联系我」入口打开同一份连接卡片 */}
        <ConnectModal open={connectOpen} onClose={() => setConnectOpen(false)} />
      </div>
    </>
  )
}
