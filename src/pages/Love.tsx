import { lookupMedia } from '@/data/media'
import { Coffee, Gift, Heart, MapPin, Music, Plane, Sparkles, Sun, UserRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import LoveHeartbeat from '@/components/LoveHeartbeat'
import { PageHead, Reveal } from '@/components/ui/primitives'
import { loveMeta, loveRecords, loveStats, type LoveRecord } from '@/data/life'
import { cn, daysBetween } from '@/lib/utils'
import { useSeo } from '@/lib/seo'
import { apiUrl } from '@/services/config'
import { useContentState } from '@/services/content-state'

const iconMap = {
  heart: Heart,
  coffee: Coffee,
  plane: Plane,
  gift: Gift,
  sun: Sun,
  music: Music,
}

const types = ['全部', '日常', '旅行', '惊喜', '成长'] as const

export default function Love() {
  const [type, setType] = useState<string>('全部')
  // 后台改记录 / 页面文案后，水合事件会推进 version，这里订阅以便重新渲染
  useContentState()
  const days = daysBetween(loveMeta.startDate)

  useSeo({
    title: '等待相遇 · 晓叶',
    description: '一个人也很好，一个人也在认真生活。写给未来那个人的信，和等待相遇的每一天。',
    path: '/life/love',
  })

  const list = useMemo(() => (type === '全部' ? loveRecords : loveRecords.filter((r) => r.type === type)), [type])

  return (
    <div className="shell">
      <PageHead
        kicker="04 / LIFE · LOVE LOG"
        title="等待相遇 · 一个人也很好"
        right={
          <div className="rounded-xl border-1.5 border-ink bg-cream px-4 py-2 text-center">
            <p className="font-mono text-[9px] tracking-[0.2em] text-ink/40">STILL WAITING</p>
            <p className="font-display text-[22px] font-extrabold leading-none">{days.toLocaleString()}<span className="ml-1 text-[10px] font-medium text-ink/45">天</span></p>
          </div>
        }
      />

      {/* TOGETHER WITH YOU 主视觉紧跟「异地第 N 年」页头标题显示 */}
      <div className="mt-8">
        <LoveHeartbeat />
      </div>

      {/* 统计卡（在一起 / 见面次数 / 一起去过城市 / 合影）放在 TOGETHER WITH YOU 下方；移动端隐藏，桌面端保留 */}
      <div className="mb-6 mt-6 hidden grid-cols-2 gap-2.5 lg:grid lg:grid-cols-4">
        {loveStats.map((s, i) => (
          <Reveal key={s.label} delay={i * 0.05}>
            <div className={cn('rounded-2xl border-1.5 border-ink p-4', i === 0 ? 'bg-ink text-paper' : 'bg-cream')}>
              <p className={cn('font-display text-[26px] font-extrabold leading-none', i === 0 ? 'text-lime' : 'text-ink')}>
                {i === 0 ? days.toLocaleString() : s.value}
                <span className="ml-1 text-[11px] font-medium text-ink/40">{s.unit}</span>
              </p>
              <p className={cn('mt-1.5 text-[11px]', i === 0 ? 'text-paper/60' : 'text-ink/50')}>{s.label}</p>
            </div>
          </Reveal>
        ))}
      </div>

      {/* 分类筛选与上方统计卡之间留出呼吸间距 */}
      <div className="mt-8 grid gap-5 lg:mt-10 lg:grid-cols-[1fr_290px]">
        <div>
          <div className="mb-4 flex flex-wrap gap-1.5">
            {types.map((t) => (
              <button
                key={t}
                onClick={() => setType(t)}
                className={cn(
                  'rounded-full border-1.5 px-3 py-1.5 text-[11px] transition',
                  type === t ? 'border-ink bg-ink text-paper' : 'border-ink/15 bg-cream text-ink/55 hover:border-ink/50',
                )}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="relative pl-6 sm:pl-8">
            <div className="absolute bottom-3 left-[9px] top-3 w-px bg-ink/15 sm:left-[13px]" />
            <div className="space-y-4">
              {list.map((r, i) => {
                const Icon = iconMap[r.icon]
                return (
                  <Reveal key={r.id} delay={i * 0.04}>
                    <div className="relative">
                      <span
                        className="absolute -left-6 top-4 z-10 flex h-[19px] w-[19px] items-center justify-center rounded-full border-1.5 border-ink sm:-left-8 sm:h-[27px] sm:w-[27px]"
                        style={{ background: r.color }}
                      >
                        <Icon size={10} />
                      </span>
                      <article className="group flex gap-2.5 rounded-2xl border-1.5 border-ink bg-cream p-2.5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-hard-sm sm:gap-3.5 sm:p-3">
                        {/* 每条记录的专属封面：加载失败时回落成同色系图形，不出现破图 */}
                        <div className="relative min-h-[106px] w-[104px] shrink-0 self-stretch overflow-hidden rounded-xl border border-ink/12 bg-sand sm:min-h-[122px] sm:w-[152px]">
                          <RecordCover record={r} />
                          <span className="absolute left-1.5 top-1.5 rounded-full border border-ink/15 bg-cream/90 px-1.5 py-0.5 font-mono text-[8.5px] text-ink/60 backdrop-blur">
                            {r.type}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1 py-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-mono text-[10px] text-ink/40">{r.date}</span>
                            <span className="flex items-center gap-1 font-mono text-[9px] text-ink/35">
                              <MapPin size={9} /> {r.place}
                            </span>
                          </div>
                          <h3 className="mt-1.5 text-[13.5px] font-bold leading-snug sm:text-[14.5px]">{r.title}</h3>
                          <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-ink/55 sm:text-[12px]">{r.desc}</p>
                        </div>
                      </article>
                    </div>
                  </Reveal>
                )
              })}
            </div>
          </div>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border-1.5 border-ink bg-lime p-5">
            <p className="flex items-center gap-1.5 font-kai text-[11.5px] tracking-[0.1em] text-ink/50">
              <Sparkles size={11} /> TO BE CONTINUED
            </p>
            <p className="mt-2 font-kai text-[32px] leading-tight">
              故事未完
              <span className="ml-1 text-[15px] text-ink/50">待续</span>
            </p>
            <p className="mt-1.5 font-kai text-[13.5px] text-ink/60">空白的那一页，留给还没出现的人。</p>
            <p className="mt-3 border-t border-ink/20 pt-3 font-kai text-[19px] leading-snug text-ink/70">
              「在那个人到来之前，先把自己的生活过成喜欢的样子。」
            </p>
          </div>

          <div className="rounded-2xl border-1.5 border-ink bg-cream p-5">
            <p className="font-kai text-[11px] tracking-[0.1em] text-ink/35">MY PROMISE</p>
            <h3 className="mt-1.5 font-kai text-[17px]">给未来的三个小约定</h3>
            <ul className="mt-2.5 space-y-2">
              {['好好吃饭，认真生活', '把日子过成想分享的样子', '相遇之前，先成为更好的自己'].map((t) => (
                <li key={t} className="flex items-center gap-2 font-kai text-[13.5px] text-ink/60">
                  <Heart size={10} className="text-coral" /> {t}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative overflow-hidden rounded-2xl border-1.5 border-ink bg-cream p-4">
            <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-sky via-grape to-coral" />
            <div className="flex items-center gap-3">
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-1.5 border-ink bg-gradient-to-br from-sky/40 via-cream to-grape/30"
                aria-hidden
              >
                <UserRound size={24} strokeWidth={1.5} className="text-ink/25" />
              </span>
              <div>
                <p className="font-kai text-[15px]">待寻找</p>
                <p className="font-kai text-[11.5px] text-ink/40">那个还没出现的人 · 留白</p>
              </div>
            </div>
            <p className="mt-3 font-kai text-[20px] leading-snug text-ink/70">「未来的某一天，这段留白会写上你的名字。」</p>
          </div>
        </aside>
      </div>
    </div>
  )
}

/** 本地封面 + 失败兜底：断网或图片缺失时回落成同色系图形，不出现破图 */
function RecordCover({ record }: { record: LoveRecord }) {
  const [failed, setFailed] = useState(false)
  const Icon = iconMap[record.icon]
  // 后台直传的封面是 /api/files/... 相对路径，需要补上 baseUrl；站内路径与外链原样使用
  const raw = lookupMedia(record.cover)?.src ?? record.cover
  const src = raw.startsWith('/api/') ? apiUrl(raw) : raw

  if (failed) {
    return (
      <div
        className="flex h-full w-full items-center justify-center"
        style={{ background: `linear-gradient(140deg, color-mix(in srgb, ${record.color} 70%, transparent), rgb(var(--c-surface)))` }}
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full border-1.5 border-ink bg-cream/85">
          <Icon size={13} />
        </span>
      </div>
    )
  }

  return (
    <>
      <img
        src={src}
        srcSet={lookupMedia(record.cover)?.srcSet}
        sizes="(max-width: 640px) 100vw, 480px"
        alt={record.title}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
      />
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/30 via-transparent to-transparent" aria-hidden />
    </>
  )
}
