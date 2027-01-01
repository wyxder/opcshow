import { Loader2, Trash2, Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { AUDIO_ACCEPT, createUploadAdapter, IMAGE_ACCEPT, UploadError } from '@/lib/editor/upload'
import { apiUrl, serverConfig } from '@/services/config'
import { cn } from '@/lib/utils'
import { AButton, Input } from '@/admin/ui'

/**
 * 后台通用「资源选择器」：文章封面 / 旅拍照片 / 唱片封面 / 平台头像 / 曲目音频共用。
 *
 * - 上传：走签名直传（图片自动压缩并设为公开；音频仅在 kind='audio' 时公开）；
 * - 地址：也可以直接粘贴站内路径或 http(s) 直链；
 * - 预览：图片显示缩略图，音频显示可试听的播放器；
 * - 移除：清空地址，前台回落到默认图案 / 「试听暂缺」。
 */
export function MediaPicker({
  value,
  onChange,
  kind = 'image',
  label,
  hint,
  disabled = false,
  onError,
  className,
}: {
  value?: string
  onChange: (next: string) => void
  kind?: 'image' | 'audio'
  label?: string
  hint?: string
  disabled?: boolean
  onError?: (message: string) => void
  className?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)
  const readonly = disabled || !serverConfig.enabled
  const category = kind === 'audio' ? '音乐盒音频' : '站内配图'
  const uploader = useMemo(
    () => createUploadAdapter({ category, makePublic: true, audioPublic: kind === 'audio' }),
    [category, kind],
  )

  const href = value ? (value.startsWith('/api/') ? apiUrl(value) : value) : ''

  const pick = async (file: File) => {
    setBusy(true)
    try {
      const media = (await uploader.upload([file]))[0]
      if (!media) throw new Error('上传未完成，请重试')
      onChange(media.url)
    } catch (err) {
      onError?.(err instanceof UploadError ? err.message : `上传失败：${(err as Error)?.message ?? '未知错误'}`)
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className={cn('space-y-2', className)}>
      {href && (
        <div className="overflow-hidden rounded-xl border-1.5 border-ink/15 bg-paper">
          {kind === 'image' ? (
            <img src={href} alt="" className="h-36 w-full object-cover" />
          ) : (
            <audio src={href} controls className="w-full" preload="none" />
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept={kind === 'audio' ? AUDIO_ACCEPT : IMAGE_ACCEPT}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void pick(file)
          }}
        />
        <AButton
          size="sm"
          variant="dark"
          disabled={readonly || busy}
          icon={busy ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? '上传中…' : label ?? (kind === 'audio' ? '上传音频' : '上传图片')}
        </AButton>
        {href && (
          <AButton size="sm" variant="danger" disabled={readonly || busy} icon={<Trash2 size={12} />} onClick={() => onChange('')}>
            移除
          </AButton>
        )}
      </div>

      <div className="flex gap-2">
        <Input
          value={draft ?? value ?? ''}
          placeholder={kind === 'audio' ? '或粘贴音频地址（/api/files/... 或 https://）' : '或粘贴图片地址（/images/... 或 https://）'}
          disabled={readonly || busy}
          onChange={(e) => setDraft(e.target.value.trim())}
          onBlur={() => {
            if (draft !== null && draft !== (value ?? '')) onChange(draft)
            setDraft(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && draft !== null) {
              onChange(draft)
              setDraft(null)
            }
          }}
        />
      </div>
      {hint && <p className="text-[10px] leading-relaxed text-admin-muted">{hint}</p>}
      {!serverConfig.enabled && <p className="text-[10px] text-admin-warning">演示模式：未配置服务端，上传与地址修改已禁用</p>}
    </div>
  )
}

/** 把多行 / 逗号分隔的地址文本解析成地址数组（后台编辑相册、照片列表时用） */
export function parseUrlList(raw: string): string[] {
  return Array.from(new Set(raw.split(/[\n,，]/).map((s) => s.trim()).filter((s) => /^(https?:\/\/|\/)/.test(s))))
}

export const toUrlListText = (list?: string[]) => (list ?? []).join('\n')