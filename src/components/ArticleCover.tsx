import { useState, type ReactNode } from 'react'
import { apiUrl } from '@/services/config'
import { cn } from '@/lib/utils'

/**
 * 真实封面图（文章封面 / 旅拍照片 / 唱片封面 / 平台头像共用）。
 *
 * - `src` 允许是站内 / 路径、http(s) 直链，或后台直传返回的 /api/files/... 地址（自动补 baseUrl）；
 * - 加载中与加载失败时都显示 `fallback`（通常是 Plate 图案），页面上永远不会出现破图；
 * - 图片加载完成后淡入，避免封面切换时闪白。
 */
export function ArticleCover({
  src,
  alt,
  fallback,
  className,
  imgClassName,
  eager = false,
}: {
  src?: string | null
  alt: string
  fallback?: ReactNode
  className?: string
  imgClassName?: string
  eager?: boolean
}) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const href = src ? (src.startsWith('/api/') ? apiUrl(src) : src) : ''

  return (
    <div className={cn('relative overflow-hidden bg-sand', className)}>
      {fallback && <div className="absolute inset-0">{fallback}</div>}
      {href && !failed && (
        <img
          src={href}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn(
            'absolute inset-0 h-full w-full select-none object-cover transition-[opacity,transform] duration-500 ease-out',
            loaded ? 'opacity-100' : 'opacity-0',
            imgClassName,
          )}
        />
      )}
    </div>
  )
}