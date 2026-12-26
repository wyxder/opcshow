import { AlertTriangle, Loader2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AButton, Field, Input, Select, Textarea } from '@/admin/ui'
import { useFocusTrap, useScrollLock } from '@/lib/a11y'
import { STORAGE_KEYS, readStored, writeStored } from '@/lib/storage'
import { usePrefersReducedMotion } from '@/lib/utils'
import { serverConfig } from '@/services/config'
import { createUploadAdapter } from '@/lib/editor/upload'
import { EditorShell, type EditorMode } from './EditorShell'
import { useArticleEditor } from './useArticleEditor'

/**
 * 后台文章编辑抽屉（design P4-1）。
 * 默认导出以支持 ContentPage 的 React.lazy；所有浏览器 API 都只在渲染函数/effect 内访问。
 */

const STATUS_TRANSITIONS: Record<string, string[]> = {
    草稿: ['待审核', '已发布', '已下线'],
    待审核: ['草稿', '已发布', '已下线'],
    已发布: ['已下线', '草稿'],
    已下线: ['草稿', '已发布'],
}

const CATEGORIES = ['RAG 工程化', 'Agent 评测', '工程手记']

function statusOptions(current: string) {
    return [current, ...(STATUS_TRANSITIONS[current] ?? [])].filter((v, i, a) => a.indexOf(v) === i)
}

type Props = {
    articleId: string
    open: boolean
    onClose: () => void
    onSaved?: () => void
}

export default function BlogEditorDrawer({ articleId, open, onClose, onSaved }: Props) {
    const panel = useRef<HTMLDivElement>(null)
    const reduce = usePrefersReducedMotion()
    const [mode, setMode] = useState<EditorMode>(() => readStored<EditorMode>(STORAGE_KEYS.adminEditorSplit, 'split'))
    const [leaveConfirm, setLeaveConfirm] = useState(false)
    const [initial, setInitial] = useState('')
    const readOnly = !serverConfig.enabled

    const editor = useArticleEditor(open ? articleId : null, { onSaved })
    const uploader = useMemo(() => createUploadAdapter({ category: '文章配图', makePublic: true }), [])

    useFocusTrap(open, panel)
    useScrollLock(open)

    useEffect(() => {
        if (open) return
        setLeaveConfirm(false)
    }, [open])

    useEffect(() => {
        if (!editor.loading && !initial) setInitial(JSON.stringify(editor.form))
    }, [editor.loading, editor.form, initial])

    useEffect(() => {
        if (editor.message.startsWith('已保存')) setInitial(JSON.stringify(editor.form))
    }, [editor.message, editor.form])

    const dirty = !!initial && JSON.stringify(editor.form) !== initial

    const changeMode = (next: EditorMode) => {
        setMode(next)
        writeStored(STORAGE_KEYS.adminEditorSplit, next)
    }

    const requestClose = () => {
        if (editor.saving) return
        if (dirty) {
            setLeaveConfirm(true)
            return
        }
        onClose()
    }

    const saveAndClose = () => {
        editor.save()
        setLeaveConfirm(false)
    }

    if (!open || typeof document === 'undefined') return null

    const dialog = (
        <div
            className="fixed inset-0 z-[80] flex justify-end bg-ink/45"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) requestClose()
            }}
        >
            <div
                ref={panel}
                role="dialog"
                aria-modal="true"
                aria-label="编辑文章"
                style={{ width: 'min(96vw, 1440px)' }}
                className={`relative flex h-[100dvh] max-h-[100dvh] flex-col border-l-1.5 border-ink bg-cream shadow-hard-lg ${reduce ? 'opacity-100' : 'animate-in'
                    }`}
            >
                <header className="flex shrink-0 items-center justify-between gap-3 border-b-1.5 border-ink bg-paper px-4 py-2.5">
                    <div className="min-w-0">
                        <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-admin-muted">Content · Markdown</p>
                        <h2 className="truncate text-[15px] font-bold text-admin-ink">{editor.form.title || '未命名文章'}</h2>
                    </div>
                    <button
                        type="button"
                        onClick={requestClose}
                        aria-label="关闭编辑抽屉"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-1.5 border-ink/20 text-admin-muted transition hover:bg-coral/15 hover:text-admin-ink"
                    >
                        <X size={15} />
                    </button>
                </header>

                <div className="shrink-0 border-b border-ink/15 bg-cream px-4 py-2.5">
                    <div className="grid gap-2.5 sm:grid-cols-[1fr_150px]">
                        <Field label="标题">
                            <Input
                                data-autofocus
                                value={editor.form.title}
                                disabled={editor.saving}
                                onChange={(e) => editor.setField('title', e.target.value)}
                                placeholder="例如：把 RAG 评测做成流水线"
                            />
                        </Field>
                        <Field label="状态" hint="变更走服务端状态机">
                            <Select
                                value={editor.form.status}
                                disabled={editor.saving || readOnly}
                                onChange={(e) => editor.setField('status', e.target.value)}
                            >
                                {statusOptions(editor.form.status).map((s) => (
                                    <option key={s}>{s}</option>
                                ))}
                            </Select>
                        </Field>
                        <Field label="分类">
                            <Select
                                value={editor.form.category}
                                disabled={editor.saving || readOnly}
                                onChange={(e) => editor.setField('category', e.target.value)}
                            >
                                {CATEGORIES.map((c) => (
                                    <option key={c}>{c}</option>
                                ))}
                            </Select>
                        </Field>
                        <Field label="摘要" className="sm:col-span-1">
                            <Input
                                value={editor.form.abstract}
                                disabled={editor.saving}
                                onChange={(e) => editor.setField('abstract', e.target.value)}
                                placeholder="一两句话说明这篇在讲什么"
                            />
                        </Field>
                        <Field label="标签" hint="逗号 / 顿号分隔；发布前必填" className="sm:col-span-2">
                            <Input
                                value={editor.form.tagsText ?? ''}
                                disabled={editor.saving || readOnly}
                                onChange={(e) => editor.setField('tagsText', e.target.value)}
                                placeholder="RAG、Agent、评测"
                            />
                        </Field>
                    </div>
                </div>

                <div className="min-h-0 flex-1 px-3 py-2.5">
                    {editor.loading ? (
                        <div className="flex h-full items-center justify-center gap-2 text-[12px] text-admin-muted">
                            <Loader2 size={14} className="animate-spin" /> 正在读取文章…
                        </div>
                    ) : editor.loadError ? (
                        <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                            <AlertTriangle size={20} className="text-admin-danger" />
                            <p className="text-[12px] text-admin-ink">文章读取失败：{editor.loadError}</p>
                            <AButton onClick={() => void editor.reload()}>重试</AButton>
                        </div>
                    ) : (
                        <EditorShell
                            value={editor.form.markdown}
                            onChange={(value) => editor.setField('markdown', value)}
                            mode={mode}
                            onModeChange={changeMode}
                            sections={editor.sections}
                            warnings={editor.warnings}
                            uploader={readOnly ? undefined : uploader}
                            disabled={readOnly}
                            onSave={() => void editor.save()}
                            saving={editor.saving}
                            onEscape={requestClose}
                        />
                    )}
                </div>

                {editor.draftAvailable && (
                    <div className="mx-4 mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-admin-ink">
                        <span>检测到未保存草稿（{new Date(editor.draftAvailable.savedAt).toLocaleString()}）</span>
                        <button className="underline" onClick={editor.restoreDraft}>
                            恢复
                        </button>
                        <button className="underline" onClick={editor.discardDraft}>
                            忽略
                        </button>
                    </div>
                )}

                {(editor.error || editor.message) && (
                    <div className="shrink-0 px-4 pb-1.5">
                        {editor.error && (
                            <p role="alert" className="flex items-center gap-1.5 text-[11px] text-admin-danger">
                                <AlertTriangle size={12} /> {editor.error}
                            </p>
                        )}
                        {editor.message && <p className="text-[11px] text-admin-muted">{editor.message}</p>}
                    </div>
                )}

                <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-1.5 border-ink bg-paper px-4 py-2.5">
                    <p className="text-[10.5px] text-admin-muted">
                        {readOnly ? '演示模式：只读，不会伪装保存成功' : '正文以 Section[] 写入 /api/content/articles/:id，状态单独走 /status'}
                    </p>
                    <div className="flex items-center gap-2">
                        <AButton disabled={editor.saving} onClick={requestClose}>
                            取消
                        </AButton>
                        <AButton
                            variant="primary"
                            disabled={editor.saving || readOnly || !!editor.conflict}
                            onClick={() => void editor.save()}
                            icon={editor.saving ? <Loader2 size={12} className="animate-spin" /> : undefined}
                        >
                            {editor.saving ? '保存中…' : editor.form.status === '已发布' ? '保存并发布' : '保存'}
                        </AButton>
                    </div>
                </footer>

                {editor.conflict && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center bg-ink/45 p-4">
                        <div role="alertdialog" aria-modal="true" aria-label="版本冲突" className="w-full max-w-md rounded-xl border-1.5 border-ink bg-cream p-4 shadow-hard">
                            <p className="flex items-center gap-2 text-[13px] font-bold text-admin-ink">
                                <AlertTriangle size={15} className="text-admin-danger" /> 内容已被其他人修改
                            </p>
                            <p className="mt-2 text-[11.5px] leading-relaxed text-admin-muted">
                                服务端当前版本：{editor.conflict.currentVersion ?? '未知'}。重新载入会丢弃本地修改；强制覆盖会用服务端版本号重发保存。
                            </p>
                            <div className="mt-3 flex flex-wrap justify-end gap-2">
                                <AButton onClick={editor.dismissConflict}>继续编辑</AButton>
                                <AButton
                                    disabled={editor.saving}
                                    onClick={() => {
                                        void editor.reload()
                                    }}
                                >
                                    重新载入
                                </AButton>
                                <AButton variant="primary" disabled={editor.saving} onClick={() => void editor.forceSave()}>
                                    强制覆盖
                                </AButton>
                            </div>
                        </div>
                    </div>
                )}

                {leaveConfirm && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center bg-ink/45 p-4">
                        <div role="alertdialog" aria-modal="true" aria-label="未保存修改" className="w-full max-w-sm rounded-xl border-1.5 border-ink bg-cream p-4 shadow-hard">
                            <p className="text-[13px] font-bold text-admin-ink">有未保存的修改</p>
                            <p className="mt-1.5 text-[11.5px] text-admin-muted">离开前要保存吗？</p>
                            <div className="mt-3 flex flex-wrap justify-end gap-2">
                                <AButton onClick={() => setLeaveConfirm(false)}>继续编辑</AButton>
                                <AButton
                                    onClick={() => {
                                        setLeaveConfirm(false)
                                        if (editor.draftAvailable) editor.discardDraft()
                                        onClose()
                                    }}
                                >
                                    放弃修改
                                </AButton>
                                <AButton variant="primary" disabled={editor.saving} onClick={saveAndClose}>
                                    保存并关闭
                                </AButton>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )

    return createPortal(dialog, document.body)
}