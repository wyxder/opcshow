import { ArrowDown, ArrowUpRight, Award, ChevronLeft, ChevronRight, ImageOff, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import certificates from 'virtual:certificates'
import { Modal } from '@/components/ui/Modal'
import './CertificateGallery.css'

type Certificate = (typeof certificates)[number]

function CertificateImage({ certificate, full = false }: { certificate: Certificate; full?: boolean }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [fallback, setFallback] = useState(false)
  return (
    <>
      {state === 'loading' && <span className="certificate-loading" role="status">正在加载…</span>}
      {state === 'error' ? (
        <span className="certificate-loading"><ImageOff size={24} />图片暂时无法显示{full ? '，可打开原图重试' : '，点击查看原图'}</span>
      ) : (
        <img
          src={full || fallback ? certificate.original : certificate.preview}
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
  const [expanded, setExpanded] = useState(false)
  const [active, setActive] = useState<number | null>(null)
  const [zoom, setZoom] = useState(false)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const viewer = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const current = active === null ? null : certificates[active]
  const close = useCallback(() => { setActive(null); setZoom(false) }, [])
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

  if (!certificates.length) return null
  const visible = expanded ? certificates : certificates.slice(0, 6)
  return (
    <div className="certificate-gallery" aria-labelledby="certificate-heading">
      <div className="certificate-intro">
        <div>
          <p className="kicker mb-2">THE CERTIFICATE COLLECTION</p>
          <h3 id="certificate-heading" ref={heading} tabIndex={-1} className="flex items-center gap-2 text-xl font-extrabold sm:text-2xl">
            每一份努力，都有回响 <Award size={22} aria-hidden="true" />
          </h3>
          <p className="mt-2 text-sm text-ink/65">把走过的路，收藏在这里。点开证书，看看每一份收获。</p>
        </div>
        <span className="certificate-count"><strong>{String(certificates.length).padStart(2, '0')}</strong> 份珍藏</span>
      </div>

      <div id="certificate-grid" className="certificate-grid">
        {visible.map((certificate, index) => (
          <button
            key={certificate.id}
            className="certificate-card"
            aria-label={`查看证书：${certificate.title}`}
            aria-haspopup="dialog"
            onClick={() => { setZoom(false); setActive(index) }}
          >
            <span className="certificate-mat">
              <span className="certificate-pin" aria-hidden="true" />
              <CertificateImage certificate={certificate} />
              <span className="certificate-view"><ZoomIn size={14} aria-hidden="true" />查看大图</span>
            </span>
            <span className="certificate-caption">
              <span className="font-mono text-xs text-ink/55">{String(index + 1).padStart(2, '0')}</span>
              <span className="min-w-0 flex-1 break-words text-sm font-semibold">{certificate.title}</span>
              <ArrowUpRight size={17} className="shrink-0" aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>

      <div className="certificate-footer">
        <span className="text-xs text-ink/65" aria-live="polite">已展示 {visible.length} / {certificates.length} 份 · 点击可浏览全部</span>
        {certificates.length > 6 && <button
          className="btn min-h-11 !text-xs"
          aria-expanded={expanded}
          aria-controls="certificate-grid"
          onClick={() => {
            setExpanded(!expanded)
            if (expanded) heading.current?.focus()
          }}
        >{expanded ? '收起证书' : `展开全部 ${certificates.length} 份`}<ArrowDown size={15} className={expanded ? 'rotate-180' : ''} /></button>}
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
