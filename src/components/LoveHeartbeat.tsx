import { motion } from 'framer-motion'
import { Sparkles, Star, UserRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Reveal } from '@/components/ui/primitives'
import { loveMeta } from '@/data/life'
import { cn, usePrefersReducedMotion } from '@/lib/utils'

const pad = (n: number) => String(n).padStart(2, '0')

/** 等待相遇计时：从起点算起的天 / 时 / 分 / 秒，每秒跳一次 */
function useWaitingClock(startDate: string) {
  const start = useMemo(() => new Date(`${startDate}T00:00:00`).getTime(), [startDate])
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const diff = Math.max(0, now - start)
  return {
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor(diff / 3_600_000) % 24,
    minutes: Math.floor(diff / 60_000) % 60,
    seconds: Math.floor(diff / 1_000) % 60,
  }
}

export default function LoveHeartbeat() {
  const { days, hours, minutes, seconds } = useWaitingClock(loveMeta.startDate)
  const reduce = usePrefersReducedMotion()

  return (
    <Reveal>
      <div className="relative overflow-hidden rounded-3xl border-1.5 border-ink bg-gradient-to-br from-sky/30 via-cream to-coral/20">
        {/* 背景柔光斑：淡蓝与淡紫交错，营造静静等待的氛围 */}
        <span className="pointer-events-none absolute -left-10 -top-10 h-44 w-44 rounded-full bg-sky/25 blur-2xl" aria-hidden />
        <span className="pointer-events-none absolute -bottom-16 right-0 h-52 w-52 rounded-full bg-grape/12 blur-3xl" aria-hidden />
        <span className="pointer-events-none absolute right-10 top-8 text-coral/45 animate-float" aria-hidden>
          <Star size={15} className="fill-current" />
        </span>
        <span className="pointer-events-none absolute left-10 top-14 text-grape/40 animate-bob" aria-hidden>
          <Sparkles size={13} />
        </span>

        <div className="relative px-4 py-8 text-center sm:px-8 sm:py-10">
          <p className="font-kai text-[12.5px] tracking-[0.2em] text-ink/45">WAITING FOR THE ONE</p>
          <p className="mt-2 font-kai text-[15.5px] text-ink/60">总有一个人，正在穿过人海向我走来</p>

          {/* 两个头像 + 中间星芒：晓叶本人照 + 空白神秘人「待寻找」 */}
          <div className="mt-6 flex items-center justify-center gap-5 sm:gap-10">
            <PhotoAvatar name="晓叶" src="/image/toux.jpg" initial="叶" tone="from-coral/70 to-rose" />
            <div className="relative flex flex-col items-center">
              <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-ink/15" aria-hidden />
              <motion.span
                className="relative flex h-9 w-9 items-center justify-center rounded-full border-1.5 border-ink bg-cream shadow-hard-sm sm:h-11 sm:w-11"
                animate={reduce ? undefined : { scale: [1, 1.14, 1], rotate: [0, 12, 0] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
              >
                <Sparkles size={17} className="fill-coral/30 text-coral" />
              </motion.span>
            </div>
            <PhotoAvatar name="待寻找" initial="?" tone="from-grape/60 to-sky" mystery />
          </div>

          <p className="mt-6 font-kai text-[12.5px] tracking-[0.08em] text-ink/45">这是我等待相遇的时间</p>

          <div className="mt-3 flex items-start justify-center gap-2 sm:gap-3">
            <TimeCell value={days} unit="天" />
            <Dot />
            <TimeCell value={pad(hours)} unit="时" />
            <Dot />
            <TimeCell value={pad(minutes)} unit="分" />
            <Dot />
            <TimeCell value={pad(seconds)} unit="秒" live />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-cream/80 px-3 py-1 font-kai text-[12px] text-ink/55 backdrop-blur">
              <Star size={10} className="text-coral" /> 一个人也要闪闪发光
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-cream/80 px-3 py-1 font-kai text-[12px] text-ink/55 backdrop-blur">
              <Sparkles size={10} className="text-grape" /> 对的人，值得慢慢等
            </span>
          </div>
        </div>
      </div>
    </Reveal>
  )
}

/** 真实照片头像：加载失败回退到首字；mystery 时渲染空白默认人像，不出现具体照片 */
function PhotoAvatar({
  name,
  src,
  initial,
  tone,
  mystery,
}: {
  name: string
  src?: string
  initial: string
  tone: string
  mystery?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const reduce = usePrefersReducedMotion()
  return (
    <div className="group flex flex-col items-center">
      <div className="relative">
        {/* 外层：缓慢旋转的渐变光环 */}
        <motion.span
          className={`absolute -inset-2 rounded-full bg-gradient-to-tr ${tone} opacity-50 blur-[6px]`}
          animate={reduce ? undefined : { rotate: 360 }}
          transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
          aria-hidden
        />
        {/* 内层：呼吸描边环 */}
        <motion.span
          className={`absolute -inset-1 rounded-full bg-gradient-to-br ${tone}`}
          animate={reduce ? undefined : { scale: [1, 1.06, 1], opacity: [0.9, 0.55, 0.9] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          aria-hidden
        />
        <span className="relative block h-[76px] w-[76px] overflow-hidden rounded-full border-1.5 border-ink bg-cream shadow-hard-sm transition-transform duration-300 group-hover:scale-[1.04] sm:h-[92px] sm:w-[92px]">
          {mystery ? (
            <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-sky/40 via-cream to-grape/30">
              <UserRound size={42} strokeWidth={1.2} className="text-ink/25" aria-hidden />
            </span>
          ) : src && !failed ? (
            <img
              src={src}
              alt={name}
              loading="lazy"
              decoding="async"
              onError={() => setFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center font-display text-[24px] font-extrabold sm:text-[28px]">
              {initial}
            </span>
          )}
        </span>
      </div>
      <span className="mt-3 font-kai text-[16px]">{name}</span>
    </div>
  )
}

/** 时间卡片：数字变化时自上滑落淡入，秒数带柔光呼吸 */
function TimeCell({ value, unit, live }: { value: number | string; unit: string; live?: boolean }) {
  const reduce = usePrefersReducedMotion()
  return (
    <div className="flex min-w-[52px] flex-col items-center sm:min-w-[68px]">
      <div
        className={cn(
          'relative flex h-[54px] w-full items-center justify-center overflow-hidden rounded-xl border-1.5 bg-cream shadow-hard-sm sm:h-[64px]',
          live ? 'border-coral/60' : 'border-ink/80',
        )}
      >
        <span
          className={cn(
            'pointer-events-none absolute inset-0',
            live ? 'animate-pulse bg-gradient-to-b from-coral/25 to-transparent' : 'bg-gradient-to-b from-grape/10 to-transparent',
          )}
          aria-hidden
        />
        <motion.span
          key={String(value)}
          initial={reduce ? false : { y: '-70%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="relative bg-gradient-to-b from-coral to-grape bg-clip-text font-kai text-[30px] leading-none tabular-nums text-transparent sm:text-[38px]"
        >
          {value}
        </motion.span>
      </div>
      <span className="mt-1.5 font-kai text-[11px] tracking-[0.16em] text-ink/45">{unit}</span>
    </div>
  )
}

function Dot() {
  return (
    <span className="flex flex-col gap-1.5 pt-4 sm:pt-5" aria-hidden>
      <span className="h-1 w-1 rounded-full bg-coral/60" />
      <span className="h-1 w-1 rounded-full bg-coral/60" />
    </span>
  )
}
