import { ArrowUpRight, ChevronLeft, ChevronRight, ImageOff, Pause, Play, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import certificates from 'virtual:certificates'
import { Modal } from '@/components/ui/Modal'
import { cn, usePrefersReducedMotion } from '@/lib/utils'
import './CertificateGallery.css'

type Certificate = (typeof certificates)[number]
type IndexedCert = { cert: Certificate; index: number }

function CertificateImage({ certificate, full = false }: { certificate: Certificate; full?: boolean }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [fallback, setFallback] = useState(false)
  // 卡片：preview（960 派生图）+ srcSet 让浏览器按卡片宽度选 480/960；灯箱：用 960 派生图快速呈现，底部「原图」按钮看完整细节
  const src = full ? certificate.preview : fallback ? certificate.original : certificate.preview
  const srcSet = !full && !fallback ? certificate.previewSrcSet || undefined : undefined
  const sizes = !full && !fallback ? certificate.previewSizes || undefined : undefined
  return (
    <>
      {state === 'loading' && <span className="certificate-loading" role="status">正在加载…</span>}
      {state === 'error' ? (
        <span className="certificate-loading"><ImageOff size={24} />图片暂时无法显示{full ? '，可打开原图重试' : '，点击查看原图'}</span>
      ) : (
        <img
          src={src}
          srcSet={srcSet}
          sizes={sizes}
          alt={certificate.title}
          loading={full ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          className={state === 'ready' ? 'is-ready' : ''}
          onLoad={() => setState('ready')}
          onError={() => {
            if (!full && !fallback && certificate.preview !== certificate.original) setFallback(true)
            else setState('error')
          }}
        />
      )}
    </>
  )
}

function CertificateCard({ item, duplicate = false, onOpen }: { item: IndexedCert; duplicate?: boolean; onOpen: (index: number) => void }) {
  const { cert, index } = item
  return (
    <button
      className="certificate-card"
      aria-label={`查看证书：${cert.title}`}
      aria-haspopup="dialog"
      aria-hidden={duplicate || undefined}
      tabIndex={duplicate ? -1 : undefined}
      onClick={() => onOpen(index)}
    >
      <span className="certificate-pin" aria-hidden="true" />
      <span className="certificate-card-top"><span>COLLECTION / {String(index + 1).padStart(2, '0')}</span><ZoomIn size={15} aria-hidden="true" /></span>
      <span className="certificate-mat">
        <CertificateImage certificate={cert} />
        <span className="certificate-view"><ZoomIn size={14} aria-hidden="true" />查看大图</span>
      </span>
      <span className="certificate-caption">
        <span className="min-w-0 flex-1 break-words text-sm font-semibold">{cert.title}</span>
        <ArrowUpRight size={17} className="shrink-0" aria-hidden="true" />
      </span>
    </button>
  )
}

/** 一行无缝跑马灯：整行渲染两份，父级 translateX(-50%) 形成循环；reverse 让该行向右跑 */
function CertificateMarquee({ items, reverse = false, speed = 70, paused, onOpen }: {
  items: IndexedCert[]
  reverse?: boolean
  speed?: number
  paused: boolean
  onOpen: (index: number) => void
}) {
  const row = (duplicate: boolean) => (
    <div className="certificate-marquee-row" aria-hidden={duplicate || undefined}>
      {items.map((item) => (
        <CertificateCard key={`${duplicate ? 'dup-' : ''}${item.cert.id}`} item={item} duplicate={duplicate} onOpen={onOpen} />
      ))}
    </div>
  )
  return (
    <div className="certificate-marquee" data-marquee>
      <div
        className={cn('certificate-track', 'animate-marquee', paused && 'is-paused')}
        style={{ animationDuration: `${speed}s`, animationDirection: reverse ? 'reverse' : 'normal' }}
      >
        {row(false)}
        {row(true)}
      </div>
    </div>
  )
}

export function CertificateGallery() {
  const reduce = usePrefersReducedMotion()
  const [paused, setPaused] = useState(false)
  const playbackPaused = paused || reduce
  const [active, setActive] = useState<number | null>(null)
  const [zoom, setZoom] = useState(false)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const viewer = useRef<HTMLDivElement>(null)
  const current = active === null ? null : certificates[active]
  const open = useCallback((index: number) => { setZoom(false); setActive(index) }, [])
  const close = useCallback(() => { setActive(null); setZoom(false) }, [])
  const navigate = useCallback((direction: number) => {
    setActive((index) => index === null ? null : (index + direction + certificates.length) % certificates.length)
    setZoom(false)
  }, [])

  // 21 张按奇偶分成两行：上排向左、下排向右，数量均衡（11 / 10）
  const [topRow, bottomRow] = useMemo(() => {
    const a: IndexedCert[] = []
    const b: IndexedCert[] = []
    certificates.forEach((cert, index) => (index % 2 === 0 ? a : b).push({ cert, index }))
    return [a, b]
  }, [])

  useEffect(() => {
    if (active === null) return
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        navigate(event.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    document.addEventListener('keydown', keydown)
    return () => document.removeEventListener('keydown', keydown)
  }, [active, navigate])

  useEffect(() => { viewer.current?.scrollTo(0, 0) }, [active, zoom])

  if (!certificates.length) return null
  return (
    <div className="certificate-gallery" aria-labelledby="certificate-heading">
      <div className="certificate-intro">
        <div>
          <h3 id="certificate-heading">奖墙 · <span className="certificate-count"><strong>{certificates.length}</strong></span> 张珍藏</h3>
          <p className="certificate-hint"><span>DRAG TO EXPLORE</span><span>左右滑动 · 点击看大图</span></p>
        </div>
        <div className="certificate-navigation">
          <button className="certificate-round certificate-play" aria-label={playbackPaused ? '播放证书自动滚动' : '暂停证书自动滚动'} title={playbackPaused ? '继续滚动' : '暂停自动滚动'} aria-pressed={playbackPaused} onClick={() => setPaused(!playbackPaused)}>
            {playbackPaused ? <Play size={16} /> : <Pause size={16} />}
          </button>
        </div>
      </div>

      <div className="certificate-marquees">
        <CertificateMarquee items={topRow} speed={72} paused={playbackPaused} onOpen={open} />
        <CertificateMarquee items={bottomRow} reverse speed={86} paused={playbackPaused} onOpen={open} />
      </div>

      <Modal open={current !== null} onClose={close} title="证书大图" kicker="CERTIFICATE ARCHIVE" className="certificate-modal max-w-5xl">
        {current && <>
          <div className="certificate-viewer-head">
            <h4 className="min-w-0 flex-1 break-words text-sm font-semibold" aria-live="polite">{current.title}</h4>
            <span className="shrink-0 font-mono text-xs" role="status">{(active ?? 0) + 1} / {certificates.length}</span>
          </div>
          <div
            ref={viewer}
            className={`certificate-viewer${zoom ? ' is-zoomed' : ''}`}
            onTouchStart={(event) => { touch.current = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null }}
            onTouchMove={(event) => { if (event.touches.length > 1) touch.current = null }}
            onTouchCancel={() => { touch.current = null }}
            onTouchEnd={(event) => {
              const start = touch.current
              touch.current = null
              if (!start || zoom || !event.changedTouches.length) return
              const dx = event.changedTouches[0].clientX - start.x
              const dy = event.changedTouches[0].clientY - start.y
              if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) navigate(dx < 0 ? 1 : -1)
            }}
          >
            <div className="certificate-image-stage"><CertificateImage key={current.id} certificate={current} full /></div>
          </div>
          <div className="certificate-toolbar">
            <button className="certificate-control" aria-label="上一张证书" disabled={certificates.length < 2} onClick={() => navigate(-1)}><ChevronLeft size={20} /></button>
            <button className="certificate-control" aria-label={zoom ? '缩小证书' : '放大证书'} aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? <ZoomOut size={19} /> : <ZoomIn size={19} />}<span>{zoom ? '还原' : '放大'}</span></button>
            <a className="certificate-control" href={current.original} target="_blank" rel="noopener noreferrer" aria-label="打开证书原图（新窗口）">原图<ArrowUpRight size={16} /></a>
            <button className="certificate-control" aria-label="下一张证书" disabled={certificates.length < 2} onClick={() => navigate(1)}><ChevronRight size={20} /></button>
          </div>
          <p className="pb-3 text-center text-xs text-ink/65">{zoom ? '拖动滚动查看细节，或打开原图' : '左右滑动或使用方向键切换 · Esc 关闭'}</p>
        </>}
      </Modal>
    </div>
  )
}
