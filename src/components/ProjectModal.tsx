import { ArrowUpRight, CalendarDays, Github, Sparkles } from 'lucide-react'
import { useState } from 'react'
import type { Project } from '@/data/projects'
import { Modal } from '@/components/ui/Modal'
import { Plate } from '@/components/ui/primitives'
import { lookupMedia } from '@/data/media'
import { cn } from '@/lib/utils'

/** 项目封面：优先真实截图，加载失败时回退到 Plate 主题图形，避免破图 */
export function ProjectCover({
  project,
  className,
  imgClassName,
  fit = 'cover',
  natural = false,
  eager = false,
}: {
  project: Project
  className?: string
  imgClassName?: string
  /** cover=裁切填满；contain=完整显示原图（配合按比例的动态高度使用） */
  fit?: 'cover' | 'contain'
  /** natural=true：图片按自身宽高比撑开容器，完整显示原图、无任何裁切或留白 */
  natural?: boolean
  /** eager=true：当前主卡立即加载并提高优先级；其余保持 lazy，避免首屏图片抢 3D 资源带宽 */
  eager?: boolean
}) {
  const [failed, setFailed] = useState(false)
  // 构建期已给大图生成 480/960 WebP 派生图：优先走派生图并交给浏览器按卡片宽度选型，
  // 原图只作为兜底（未登记的历史图片仍可正常显示）。
  const media = project.cover ? lookupMedia(project.cover) : null
  const src = media?.src ?? project.cover
  const sizes = media ? '(max-width: 640px) 92vw, 640px' : undefined
  const loading = eager ? 'eager' : 'lazy'
  // React 18 尚未内建 fetchPriority 属性，用原生小写属性透传，避免开发态告警
  const priorityAttr = eager ? { fetchpriority: 'high' } : {}

  // 自然比例模式：用派生图的原始宽高在容器上预留比例，图片未到时不塌成 0 高、不抖布局
  if (natural) {
    return (
      <div
        className={cn('relative overflow-hidden', className)}
        style={
          project.cover && !failed && media?.width && media?.height
            ? { aspectRatio: `${media.width} / ${media.height}` }
            : undefined
        }
      >
        {project.cover && !failed ? (
          <>
            <Plate motif={project.motif} accent={project.accent} className="absolute inset-0" />
            <img
              src={src}
              srcSet={media?.srcSet}
              sizes={sizes}
              width={media?.width}
              height={media?.height}
              alt={project.title}
              loading={loading}
              {...priorityAttr}
              decoding="async"
              onError={() => setFailed(true)}
              className={cn('relative block h-auto w-full', imgClassName)}
            />
          </>
        ) : (
          <Plate motif={project.motif} accent={project.accent} className="aspect-[16/9] w-full" />
        )}
      </div>
    )
  }

  return (
    <div className={cn('relative overflow-hidden', className)}>
      <Plate motif={project.motif} accent={project.accent} className="absolute inset-0" />
      {project.cover && !failed && (
        <img
          src={src}
          srcSet={media?.srcSet}
          sizes={sizes}
          width={media?.width}
          height={media?.height}
          alt={project.title}
          loading={loading}
          {...priorityAttr}
          decoding="async"
          onError={() => setFailed(true)}
          className={cn(
            'absolute inset-0 h-full w-full',
            fit === 'contain' ? 'object-contain' : 'object-cover object-top',
            imgClassName,
          )}
        />
      )}
    </div>
  )
}

export function ProjectModal({ project, onClose }: { project: Project | null; onClose: () => void }) {
  return (
    <Modal open={!!project} onClose={onClose} bare className="max-w-3xl">
      {project && (
        <div>
          {/* 顶部区：Plate 只作背景，文字全部走正常文档流，避免绝对定位溢出遮挡 */}
          <div className="relative isolate overflow-hidden">
            <Plate motif={project.motif} accent={project.accent} className="absolute inset-0" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-cream/70 to-cream" />
            <div className="relative px-6 pb-4 pt-9 sm:px-7">
              <p className="mb-2 font-mono text-[10px] tracking-[0.2em] text-ink/50">{project.en}</p>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="tag bg-lime">{project.category}</span>
                <span className="tag">
                  <CalendarDays size={11} /> {project.period}
                </span>
              </div>
              {/* 标题 + GitHub / 立即体验：同一行紧靠排列，窄屏自动换行 */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
                <h3 className="text-[clamp(20px,3vw,28px)] font-extrabold leading-tight">{project.title}</h3>
                <div className="flex shrink-0 items-center gap-2">
                  {project.github && (
                    <a
                      href={project.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${project.title} 的 GitHub`}
                      title="查看 GitHub"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border-1.5 border-ink bg-cream text-ink shadow-hard-sm transition hover:-translate-y-0.5 hover:bg-ink hover:text-paper hover:shadow-hard"
                    >
                      <Github size={15} />
                    </a>
                  )}
                  {project.demo && (
                    <a
                      href={project.demo}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border-1.5 border-ink bg-lime px-3.5 py-1.5 text-[12px] font-semibold text-ink shadow-hard-sm transition hover:-translate-y-0.5 hover:shadow-hard"
                    >
                      立即体验 <ArrowUpRight size={13} />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="px-6 pb-5 sm:px-7">
            {project.award && (
              <p className="mb-3 flex items-start gap-2 rounded-xl border border-ink/12 bg-lime/25 px-3 py-2 text-[12px] font-medium">
                <Sparkles size={14} className="mt-0.5 shrink-0" /> {project.award}
              </p>
            )}
            <p className="text-[13.5px] leading-relaxed text-ink-soft">{project.summary}</p>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {project.metrics.map((m) => (
                <div key={m.label} className="rounded-xl border border-ink/12 bg-paper px-3 py-2.5">
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/40">{m.label}</p>
                  <p className="mt-1 text-[13px] font-bold leading-tight">{m.value}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-2">
              {project.bullets.map((b) => (
                <div key={b.k} className="flex gap-3 border-b border-dashed border-ink/10 pb-2 last:border-0">
                  <span
                    className="mt-px inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-[5px] text-[10px] font-semibold leading-none"
                    style={{
                      borderColor: `color-mix(in srgb, ${project.accent} 42%, transparent)`,
                      background: `color-mix(in srgb, ${project.accent} 16%, transparent)`,
                    }}
                  >
                    <span className="h-1 w-1 rounded-full" style={{ background: project.accent }} />
                    {b.k}
                  </span>
                  <p className="text-[13px] leading-relaxed text-ink-soft">{b.v}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {project.stack.map((s) => (
                <span key={s} className="rounded-md border border-ink/15 bg-cream px-2 py-1 font-mono text-[10px] text-ink/60">
                  {s}
                </span>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-3.5">
              <p className="font-hand text-[18px] text-ink/55">项目细节可以当面聊，代码也能现场跑。</p>
              <a
                href="mailto:wyxcode@qq.com"
                className="inline-flex items-center gap-1.5 rounded-full border-1.5 border-ink bg-ink px-4 py-2 text-[12px] text-paper transition hover:-translate-y-0.5 hover:shadow-hard-sm"
              >
                聊聊这个项目 <ArrowUpRight size={13} />
              </a>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}