import { useCallback, useEffect, useRef, useState } from 'react'
import type { Section } from '@/data/articles'
import { Segmented } from '@/admin/ui'
import type { ConvertWarning } from '@/lib/editor/md-to-sections'
import { fileMarkdown, imageMarkdown, type UploadAdapter, type UploadProgress } from '@/lib/editor/upload'
import { EditorErrorBoundary } from './ErrorBoundary'
import { PreviewPane } from './PreviewPane'
import { SourcePane, type SourcePaneHandle } from './SourcePane'
import { Toolbar } from './Toolbar'

/**
 * 编辑器外壳（design P3-1）。它是选型切换的唯一边界：
 * 不 import @codemirror/* 或 katex，只组合 SourcePane / PreviewPane / Toolbar。
 */

export type EditorMode = 'split' | 'source' | 'preview'

export type EditorShellProps = {
    value: string
    onChange: (value: string) => void
    mode: EditorMode
    onModeChange: (mode: EditorMode) => void
    sections: Section[]
    warnings: ConvertWarning[]
    uploader?: UploadAdapter
    disabled?: boolean
    onSave?: () => void
    saving?: boolean
    onEscape?: () => void
}

const MODE_OPTIONS: { key: EditorMode; label: string }[] = [
    { key: 'split', label: '分屏' },
    { key: 'source', label: '源码' },
    { key: 'preview', label: '预览' },
]

export function EditorShell({
    value,
    onChange,
    mode,
    onModeChange,
    sections,
    warnings,
    uploader,
    disabled,
    onSave,
    saving,
    onEscape,
}: EditorShellProps) {
    const source = useRef<SourcePaneHandle>(null)
    const [progress, setProgress] = useState<UploadProgress | null>(null)
    const [uploadError, setUploadError] = useState('')

    const insert = useCallback((text: string) => source.current?.insertAtCursor(text), [])
    const wrap = useCallback((before: string, after: string) => source.current?.wrapSelection(before, after), [])

    const handleFiles = useCallback(
        async (files: File[]) => {
            if (!uploader || disabled) return
            setUploadError('')
            try {
                const media = await uploader.upload(files, setProgress)
                if (!media.length) return
                const markdown = media.map((item) => (item.kind === 'image' ? imageMarkdown(item) : fileMarkdown(item))).join('\n\n')
                insert(`\n${markdown}\n`)
            } catch (err) {
                setUploadError((err as Error).message)
            } finally {
                setProgress(null)
            }
        },
        [uploader, disabled, insert],
    )

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
                event.preventDefault()
                if (!saving) onSave?.()
                return
            }
            if (event.key === 'Escape') onEscape?.()
        }
        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
    }, [onSave, onEscape, saving])

    const errorCount = warnings.filter((w) => w.level === 'error').length
    const warnCount = warnings.length - errorCount

    return (
        <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border-1.5 border-ink/15 bg-paper">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/15 bg-cream px-2.5 py-1.5">
                <Toolbar
                    disabled={disabled || saving}
                    uploader={uploader}
                    onInsert={insert}
                    onWrap={wrap}
                    onFiles={(files) => void handleFiles(files)}
                />
                <Segmented options={MODE_OPTIONS} value={mode} onChange={onModeChange} />
            </div>

            {(progress || uploadError) && (
                <div className="flex items-center gap-2 border-b border-ink/15 bg-lime/10 px-3 py-1.5 text-[10.5px] text-ink/65">
                    {progress && (
                        <span>
                            正在上传 {progress.index + 1}/{progress.total}：{progress.file.name}
                            {progress.status === 'failed' && progress.message ? ` · ${progress.message}` : ''}
                        </span>
                    )}
                    {uploadError && <span className="text-admin-danger">{uploadError}</span>}
                </div>
            )}

            <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-2">
                <div className={mode === 'preview' ? 'hidden' : 'min-h-0 border-b border-ink/15 md:border-b-0 md:border-r'}>
                    <EditorErrorBoundary value={value} onChange={onChange} disabled={disabled || saving} onReset={() => undefined}>
                        <SourcePane
                            ref={source}
                            value={value}
                            onChange={onChange}
                            onFiles={(files) => void handleFiles(files)}
                            disabled={disabled || saving}
                            onFatal={() => undefined}
                        />
                    </EditorErrorBoundary>
                </div>
                <div className={mode === 'source' ? 'hidden' : 'min-h-0'}>
                    <PreviewPane sections={sections} disabled={disabled} />
                </div>
            </div>

            {(errorCount > 0 || warnCount > 0) && (
                <div
                    className={
                        errorCount > 0
                            ? 'border-t border-ink/15 bg-admin-danger/10 px-3 py-1.5 text-[10.5px] text-admin-danger'
                            : 'border-t border-ink/15 bg-amber-500/10 px-3 py-1.5 text-[10.5px] text-ink/65'
                    }
                >
                    {errorCount > 0
                        ? `有 ${errorCount} 处无法保存的问题，请查看转换提示`
                        : `已自动降级 ${warnCount} 处格式，保存前可查看提示`}
                </div>
            )}
        </div>
    )
}