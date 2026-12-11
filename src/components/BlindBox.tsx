import { motion } from 'framer-motion'
import {
  ArrowRight,
  Camera,
  Heart,
  MessageCircle,
  Music,
  Shuffle,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn, usePrefersReducedMotion } from '@/lib/utils'

/* ---------------------------------------------------------------------------
 * 首页「幸运盲盒」入口（2026-12-11 改版）
 *
 * 视觉与盲盒弹窗的第一界面一致：深色舞台 + 3D 盲盒 + 表情/蝴蝶结/光斑。
 * 点击卡片原地 3D 翻转，从 5 个生活入口里随机翻一个，默认落点仍是留言墙；
 * 结果面整卡可点击跳转，底部「再抽一次」会先翻回盲盒面再拆一次。
 * ------------------------------------------------------------------------- */

type BoxTarget = {
  key: string
  to: string
  name: string
  tag: string
  desc: string
  icon: LucideIcon
  /** 结果卡封面（本地压缩图，避免外链与破图） */
  cover: string
  /** 主题色值，用于图标底色 / 顶部色条 / 柔光，跟随换肤 */
  color: string
}

const TARGETS: BoxTarget[] = [
  {
    key: 'moments',
    to: '/life/moments',
    name: '朋友圈',
    tag: 'MOMENTS',
    desc: '生活碎片、深夜碎碎念，还有突然冒出来的灵感。',
    icon: MessageCircle,
    cover: '/images/blindbox/moments.webp',
    color: 'rgb(var(--c-blue))',
  },
  {
    key: 'travel',
    to: '/life/travel',
    name: '旅拍相册',
    tag: 'TRAVEL ALBUM',
    desc: '走过的城市，和镜头里没舍得删掉的帧。',
    icon: Camera,
    cover: '/images/blindbox/travel.webp',
    color: 'rgb(var(--c-sky))',
  },
  {
    key: 'love',
    to: '/life/love',
    name: '恋爱记录',
    tag: 'LOVE LOG',
    desc: '一个人也在认真生活的时间胶囊。',
    icon: Heart,
    cover: '/images/blindbox/love.webp',
    color: 'rgb(var(--c-rose))',
  },
  {
    key: 'music',
    to: '/life/music',
    name: '音乐盒',
    tag: 'MUSIC BOX',
    desc: '耳机里循环的歌单，和声音收藏夹。',
    icon: Music,
    cover: '/images/blindbox/music.webp',
    color: 'rgb(var(--c-grape))',
  },
  {
    key: 'guestbook',
    to: '/me/guestbook',
    name: '留言墙',
    tag: 'GUESTBOOK',
    desc: '来都来了，在弹幕墙留一句话给我。',
    icon: Sparkles,
    cover: '/images/blindbox/guestbook.webp',
    color: 'rgb(var(--c-coral))',
  },
]

/** 默认落点：留言墙 */
const DEFAULT_TARGET = TARGETS[TARGETS.length - 1]
const pand = (n: number) => String(n).padStart(2, '0')

function pickTarget(excludeKey?: string) {
  const pool = TARGETS.filter((t) => t.key !== excludeKey)
  return pool[Math.floor(Math.random() * pool.length)] ?? DEFAULT_TARGET
}

export function BlindBox({ className }: { className?: string }) {
  const reduce = usePrefersReducedMotion()
  const [result, setResult] = useState<BoxTarget>(DEFAULT_TARGET)
  const [face, setFace] = useState<'box' | 'result'>('box')
  const [rolling, setRolling] = useState(false)
  const timers = useRef<number[]>([])

  const clearTimers = () => {
    timers.current.forEach((id) => {
      window.clearTimeout(id)
      window.clearInterval(id)
    })
    timers.current = []
  }

  const startRoll = () => {
    const previous = result.key
    setRolling(true)
    if (reduce) {
      setResult(pickTarget(previous))
      setFace('result')
      setRolling(false)
      return
    }
    let ticks = 0
    const interval = window.setInterval(() => {
      ticks += 1
      setResult(pickTarget())
      if (ticks >= 10) {
        window.clearInterval(interval)
        // 最终结果不与上一次重复，避免「拆了等于没拆」
        setResult(pickTarget(previous))
        const flip = window.setTimeout(() => {
          setFace('result')
          setRolling(false)
        }, 200)
        timers.current.push(flip)
      }
    }, 85)
    timers.current.push(interval)
  }

  const draw = () => {
    if (rolling) return
    clearTimers()
    // 结果面点「再抽」只翻回盲盒面，不自动开盒；由用户再次点击「点击开盲盒」
    if (face === 'result') {
      setFace('box')
      return
    }
    if (reduce) {
      setResult((cur) => pickTarget(cur.key))
      setFace('result')
      return
    }
    startRoll()
  }

  useEffect(() => clearTimers, [])

  return (
    <div className={cn('relative h-[300px] w-full [perspective:1500px] sm:h-[324px]', className)}>
      <motion.div
        className="relative h-full w-full"
        style={{ transformStyle: 'preserve-3d' }}
        initial={false}
        animate={{ rotateY: face === 'result' ? 180 : 0 }}
        transition={reduce ? { duration: 0 } : { duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
          <BoxFace candidate={result} rolling={rolling} active={face === 'box'} onDraw={draw} />
        </div>
        <div
          className="absolute inset-0"
          style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
        >
          <ResultCard target={result} active={face === 'result'} onRedraw={draw} />
        </div>
      </motion.div>
    </div>
  )
}

/* ------------------------------- 盲盒面 ------------------------------- */
function BoxFace({
  candidate,
  rolling,
  active,
  onDraw,
}: {
  candidate: BoxTarget
  rolling: boolean
  active: boolean
  onDraw: () => void
}) {
  return (
    <button
      type="button"
      onClick={onDraw}
      aria-disabled={rolling}
      tabIndex={active ? 0 : -1}
      aria-hidden={!active}
      aria-label="打开幸运盲盒，随机进入一个页面"
      className="group absolute inset-0 flex w-full flex-col items-stretch overflow-hidden rounded-[22px] border-1.5 border-paper/20 bg-ink text-left text-paper shadow-[6px_6px_0_rgb(var(--c-coral)/0.9)] transition-transform duration-300 hover:-translate-y-1 hover:border-coral/60"
    >
      <span className="pointer-events-none absolute inset-0 halftone opacity-[0.18]" aria-hidden />
      <span className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-grape/35 blur-2xl" aria-hidden />
      <span className="pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full bg-coral/25 blur-2xl" aria-hidden />

      <span className="relative flex items-center justify-between px-5 pt-3 font-mono text-[8.5px] tracking-[0.2em] text-paper/45">
        <span className="inline-flex items-center gap-1.5">
          <span className={cn('h-1.5 w-1.5 rounded-full bg-coral', rolling ? 'animate-ping' : 'animate-blink')} />
          {rolling ? 'OPENING…' : 'LUCKY BOX'}
        </span>
        <span>WYX.SPACE</span>
      </span>

      <span className="relative flex flex-1 flex-col items-center justify-center px-5 pb-3">
        {/* 开盒入口放在原 MY LITTLE UNIVERSE 的位置，整卡点击同样生效 */}
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-1.5 px-3.5 py-1.5 text-[11px] font-bold transition-all duration-300',
            rolling
              ? 'border-paper/15 bg-paper/5 text-paper/45'
              : 'border-ink bg-paper text-ink group-hover:bg-coral group-hover:text-cream',
          )}
        >
          <Shuffle size={12} className={rolling ? 'animate-spin' : 'transition-transform duration-300 group-hover:rotate-12'} />
          {rolling ? '拆盒中…' : '点击开盲盒'}
        </span>
        <div className="relative mt-1 h-[150px] w-[176px] shrink-0">
          <div className="absolute left-1/2 top-1/2 origin-center -translate-x-1/2 -translate-y-1/2 scale-[0.8]">
            <BlindBoxArt rolling={rolling} />
          </div>
        </div>
        <span className="mt-0.5 flex flex-col items-center">
          {rolling ? (
            <>
              <span className="text-[17px] font-bold leading-none text-paper">{candidate.name}</span>
              <span className="mt-1 font-mono text-[8px] tracking-[0.24em] text-paper/40">{candidate.tag}</span>
            </>
          ) : (
            <span className="font-display text-[17px] font-extrabold leading-tight text-paper">今天翻我的哪个角落？</span>
          )}
        </span>
        <span className="mt-1.5 text-center font-hand text-[15px] leading-tight text-paper/45">抽到哪儿，就逛到哪儿。</span>
      </span>
    </button>
  )
}

/* ------------------------------- 结果面 ------------------------------- */
function ResultCard({
  target,
  active,
  onRedraw,
}: {
  target: BoxTarget
  active: boolean
  onRedraw: () => void
}) {
  const Icon = target.icon
  const idx = TARGETS.findIndex((t) => t.key === target.key) + 1
  const [coverFailed, setCoverFailed] = useState(false)

  useEffect(() => setCoverFailed(false), [target.key])

  return (
    <>
      <Link
        to={target.to}
        tabIndex={active ? 0 : -1}
        aria-hidden={!active}
        aria-label={`进入${target.name}`}
        className="group absolute inset-0 flex flex-col overflow-hidden rounded-[22px] border-1.5 border-ink bg-ink text-paper shadow-hard-sm transition-transform duration-300 hover:-translate-y-0.5"
      >
        {/* 封面：每个落点对应一张实景图，标题压在底部暗化区域上 */}
        {coverFailed ? (
          <span
            className="absolute inset-0 flex items-center justify-center"
            style={{ background: `linear-gradient(135deg, ${target.color}, rgb(var(--c-ink)))` }}
            aria-hidden
          >
            <Icon size={46} strokeWidth={1.6} className="text-paper/70" />
          </span>
        ) : (
          <img
            src={target.cover}
            alt={`${target.name}封面`}
            loading="lazy"
            decoding="async"
            onError={() => setCoverFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
        )}
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/55 via-ink/5 to-ink/85" aria-hidden />
        <span
          className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3"
          style={{
            background: `linear-gradient(to top, color-mix(in srgb, ${target.color} 18%, rgb(var(--c-ink))) 4%, rgb(var(--c-ink) / 0.78) 42%, transparent 100%)`,
          }}
          aria-hidden
        />

        <div className="relative flex items-center justify-between px-4 pt-3.5 pr-[84px] font-mono text-[8px] tracking-[0.2em] text-paper/75">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: target.color }} />
            YOU GOT · {pand(idx)}/05
          </span>
        </div>

        <div className="relative mt-auto px-4 pb-3.5">
          <motion.div
            key={target.key}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <p className="font-mono text-[8px] tracking-[0.24em] text-paper/65">{target.tag}</p>
            <h3 className="mt-1 font-display text-[26px] font-black leading-none tracking-tight text-paper drop-shadow-[0_2px_10px_rgb(0_0_0/0.45)]">
              {target.name}
            </h3>
            <p className="mt-1.5 max-w-[21em] text-[10.5px] leading-relaxed text-paper/75">{target.desc}</p>
          </motion.div>
          <span className="mt-2.5 inline-flex items-center gap-1 rounded-full border-1.5 border-ink bg-paper px-3 py-1.5 text-[10.5px] font-bold text-ink transition-colors duration-200 group-hover:border-coral group-hover:bg-coral group-hover:text-cream">
            去这里 <ArrowRight size={11} className="transition-transform duration-300 group-hover:translate-x-0.5" />
          </span>
        </div>
      </Link>

      {/* 与 Link 同级，放在右上角，避开移动端右下角的 AI 浮钮 */}
      <button
        type="button"
        onClick={onRedraw}
        tabIndex={active ? 0 : -1}
        aria-hidden={!active}
        aria-label="再抽一次盲盒"
        className="absolute right-3 top-3 z-10 inline-flex items-center gap-1 rounded-full border-1.5 border-paper/35 bg-ink/40 px-2.5 py-1.5 text-[9.5px] font-bold text-paper backdrop-blur transition-all duration-200 hover:-translate-y-0.5 hover:rotate-6 hover:border-coral hover:bg-coral"
      >
        <Shuffle size={10} /> 再抽
      </button>
    </>
  )
}

/* ------------------------------ 3D 盲盒本体 ------------------------------ */
/** 深色舞台上的 3D 盲盒：亮色盒子 + 表情 + 蝴蝶结；拆盒时盒盖弹开、整盒抖动 */
function BlindBoxArt({ rolling }: { rolling: boolean }) {
  const reduce = usePrefersReducedMotion()
  return (
    <motion.div
      className="relative my-2 h-[168px] w-[200px] shrink-0"
      animate={
        reduce
          ? undefined
          : rolling
            ? { y: [0, -4, 0], rotate: [0, -3.2, 3.2, -2.2, 2.2, 0] }
            : { y: [0, -3, 0] }
      }
      transition={
        rolling
          ? { duration: 0.58, repeat: Infinity, ease: 'easeInOut' }
          : { duration: 4.5, repeat: Infinity, ease: 'easeInOut' }
      }
    >
      <span className="absolute left-1/2 top-8 h-28 w-28 -translate-x-1/2" aria-hidden>
        <motion.span
          className="block h-full w-full rounded-full bg-rose/30 blur-2xl"
          animate={reduce ? undefined : { opacity: rolling ? 0.95 : 0.6, scale: rolling ? 1.22 : 1 }}
          transition={{ duration: 0.4 }}
        />
      </span>

      <motion.span
        className="absolute left-2 top-10 font-display text-[13px] text-paper/60"
        animate={reduce ? undefined : { opacity: [0.25, 0.9, 0.25], scale: [0.9, 1.1, 0.9] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        aria-hidden
      >
        ✦
      </motion.span>
      <motion.span
        className="absolute right-1 top-24 font-display text-[10px] text-coral/70"
        animate={reduce ? undefined : { opacity: [0.2, 0.85, 0.2], y: [0, -3, 0] }}
        transition={{ duration: 3.1, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
        aria-hidden
      >
        ✦
      </motion.span>

      <span
        className="absolute right-0 top-0 flex h-8 w-8 rotate-6 items-center justify-center rounded-full border-1.5 border-ink bg-paper font-display text-[15px] font-black text-coral"
        aria-hidden
      >
        ?
      </span>

      {/* 蝴蝶结 + 盒盖：拆盒时向上弹开 */}
      <motion.div
        className="absolute inset-x-0 top-[13px] h-[61px]"
        animate={reduce ? undefined : rolling ? { y: -16, rotate: -5 } : { y: 0, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 240, damping: 16 }}
      >
        <span className="absolute left-[71px] top-0 h-[20px] w-[26px] -rotate-[20deg] rounded-full border-1.5 border-ink bg-rose" aria-hidden />
        <span className="absolute left-[103px] top-0 h-[20px] w-[26px] rotate-[20deg] rounded-full border-1.5 border-ink bg-rose" aria-hidden />
        <span className="absolute left-[94px] top-[8px] h-[15px] w-[15px] rounded-full border-1.5 border-ink bg-coral" aria-hidden />
        <div className="absolute left-[13px] top-[27px] h-[34px] w-[174px] rounded-[10px] border-1.5 border-ink bg-gradient-to-b from-rose to-coral shadow-hard-sm">
          <span className="absolute left-1/2 top-0 h-full w-6 -translate-x-1/2 bg-paper/30" aria-hidden />
        </div>
      </motion.div>

      {/* 盒身 */}
      <div className="absolute left-[23px] top-[72px] h-[86px] w-[154px] rounded-b-[16px] rounded-t-[8px] border-1.5 border-ink bg-gradient-to-b from-coral to-grape">
        <span className="absolute left-1/2 top-0 h-full w-6 -translate-x-1/2 bg-paper/20" aria-hidden />
        <span className="absolute left-1/2 top-[20px] flex -translate-x-1/2 gap-6" aria-hidden>
          <span className="relative h-4 w-3 rounded-full bg-paper">
            <span className="absolute left-1/2 top-1 h-2 w-2 -translate-x-1/2 rounded-full bg-ink" />
          </span>
          <span className="relative h-4 w-3 rounded-full bg-paper">
            <span className="absolute left-1/2 top-1 h-2 w-2 -translate-x-1/2 rounded-full bg-ink" />
          </span>
        </span>
        <span className="absolute left-[38px] top-[36px] h-2 w-4 rounded-full bg-rose/60" aria-hidden />
        <span className="absolute right-[38px] top-[36px] h-2 w-4 rounded-full bg-rose/60" aria-hidden />
        <span className="absolute left-1/2 top-[42px] h-2 w-5 -translate-x-1/2 rounded-b-full border-b-2 border-paper/80" aria-hidden />
      </div>

      <span className="absolute bottom-0 left-1/2 h-2.5 w-28 -translate-x-1/2 rounded-full bg-ink/30 blur-sm" aria-hidden />
    </motion.div>
  )
}