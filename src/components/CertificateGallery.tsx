import { ArrowUpRight, ChevronLeft, ChevronRight, ImageOff, Pause, Play, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import certificates from 'virtual:certificates'
import { Modal } from '@/components/ui/Modal'
import { usePrefersReducedMotion } from '@/lib/utils'
import './CertificateGallery.css'

type Certificate = (typeof certificates)[number]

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

export function CertificateGallery() {
  // Manual pause persists; browsing only suspends playback briefly.
  const [paused, setPaused] = useState<boolean | null>(null)
  const [browsing, setBrowsing] = useState(false)
  const resumeTimer = useRef<ReturnType<typeof setTimeout>>()
  const pointerHeld = useRef(false)
  const [inView, setInView] = useState(false)
  const [progress, setProgress] = useState(0)
  const reduce = usePrefersReducedMotion()
  const playbackPaused = paused ?? reduce
  const pauseFor = useCallback((duration = 1800) => {
    clearTimeout(resumeTimer.current)
    setBrowsing(true)
    resumeTimer.current = setTimeout(() => setBrowsing(false), duration)
  }, [])
  useEffect(() => () => clearTimeout(resumeTimer.current), [])
  const rail = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)
  const [active, setActive] = useState<number | null>(null)
  const [zoom, setZoom] = useState(false)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const viewer = useRef<HTMLDivElement>(null)
  const current = active === null ? null : certificates[active]
  const close = useCallback(() => { setActive(null); setZoom(false); pauseFor(700) }, [pauseFor])
  const navigate = useCallback((direction: number) => {
    setActive((index) => index === null ? null : (index + direction + certificates.length) % certificates.length)
    setZoom(false)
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

  useEffect(() => {
    const release = () => {
      if (!pointerHeld.current) return
      pointerHeld.current = false
      drag.current = null
      rail.current?.classList.remove('is-dragging')
      pauseFor()
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.removeEventListener('blur', release)
    }
  }, [pauseFor])

  useEffect(() => {
    if (!rail.current) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: .1 })
    observer.observe(rail.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = rail.current
    if (!element || playbackPaused || browsing || active !== null || !inView) return
    let frame = 0
    let previous = 0
    let position = element.scrollLeft
    const tick = (time: number) => {
      if (previous && !document.hidden && !pointerHeld.current) {
        position += Math.min(time - previous, 50) * .025
        const end = element.scrollWidth - element.clientWidth
        if (position >= end && end > 0) position = 0
        element.scrollLeft = position
      }
      previous = time
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playbackPaused, browsing, active, inView])

  const scrollCards = (direction: number) => {
    const element = rail.current
    if (!element) return
    pauseFor()
    const step = (element.querySelector('button')?.offsetWidth ?? 300) + parseFloat(getComputedStyle(element).columnGap)
    const end = element.scrollWidth - element.clientWidth
    const left = direction > 0 && element.scrollLeft >= end - 2 ? 0 : direction < 0 && element.scrollLeft <= 2 ? end : element.scrollLeft + step * direction
    element.scrollTo({ left, behavior: reduce ? 'auto' : 'smooth' })
  }

  if (!certificates.length) return null
  return (
    <div className="certificate-gallery" aria-labelledby="certificate-heading">
      <div className="certificate-intro">
        <div>
          <h3 id="certificate-heading">奖墙 · <span className="certificate-count"><strong>{certificates.length}</strong></span> 张珍藏</h3>
          <p className="certificate-hint"><span>DRAG TO EXPLORE</span><span>左右滑动 · 点击看大图</span></p>
        </div>
        <div className="certificate-navigation">
          <button className="certificate-round certificate-play" aria-label={playbackPaused ? '播放证书自动滚动' : '暂停证书自动滚动'} title={playbackPaused ? '继续向左滚动' : '暂停自动滚动'} aria-pressed={playbackPaused} onClick={() => {
            setPaused(!playbackPaused)
            clearTimeout(resumeTimer.current)
            setBrowsing(false)
          }}>{playbackPaused ? <Play size={16} /> : <Pause size={16} />}</button>
          <button className="certificate-round" aria-label="向左浏览证书" onClick={() => scrollCards(-1)}><ChevronLeft size={23} /></button>
          <button className="certificate-round" aria-label="向右浏览证书" onClick={() => scrollCards(1)}><ChevronRight size={23} /></button>
        </div>
      </div>

      <div ref={rail} className="certificate-rail" role="region" aria-label="证书横向浏览" tabIndex={0}
        onScroll={(event) => { const element = event.currentTarget; setProgress(element.scrollLeft / Math.max(1, element.scrollWidth - element.clientWidth)) }}
        onWheel={() => pauseFor()}
        onFocus={() => pauseFor()}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); scrollCards(event.key === 'ArrowLeft' ? -1 : 1) }
        }}
        onPointerDown={(event) => {
          suppressClick.current = false
          pointerHeld.current = true
          pauseFor()
          if (event.pointerType === 'mouse' && event.button === 0) drag.current = { x: event.clientX, left: event.currentTarget.scrollLeft, moved: false }
        }}
        onPointerMove={(event) => {
          const start = drag.current
          if (!start) return
          pauseFor()
          const delta = event.clientX - start.x
          if (Math.abs(delta) > 6) { start.moved = true; suppressClick.current = true; event.currentTarget.setPointerCapture(event.pointerId) }
          if (start.moved) { event.currentTarget.scrollLeft = start.left - delta; event.currentTarget.classList.add('is-dragging') }
        }}
        onPointerUp={(event) => { drag.current = null; event.currentTarget.classList.remove('is-dragging'); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) }}
        onPointerCancel={(event) => { drag.current = null; event.currentTarget.classList.remove('is-dragging') }}
        onClickCapture={(event) => { if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false } }}>
        {certificates.map((certificate, index) => (
          <button
            key={certificate.id}
            className="certificate-card"
            aria-label={`查看证书：${certificate.title}`}
            aria-haspopup="dialog"
            onClick={() => { setZoom(false); setActive(index) }}
          >
            <span className="certificate-pin" aria-hidden="true" />
            <span className="certificate-card-top"><span>COLLECTION / {String(index + 1).padStart(2, '0')}</span><ZoomIn size={15} aria-hidden="true" /></span>
            <span className="certificate-mat">
              <CertificateImage certificate={certificate} />
              <span className="certificate-view"><ZoomIn size={14} aria-hidden="true" />查看大图</span>
            </span>
            <span className="certificate-caption">
              <span className="min-w-0 flex-1 break-words text-sm font-semibold">{certificate.title}</span>
              <ArrowUpRight size={17} className="shrink-0" aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>

      <div className="certificate-progress" aria-hidden="true"><span style={{ left: `${progress * 80}%` }} /></div>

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
