import { useEffect, useState, type ReactNode } from 'react'
import { AButton, AdminModal, Input } from '@/admin/ui'

/**
 * 统一危险操作确认弹窗（design.md 1.1.3 / 任务 1.6）。
 *
 * 替代分散的 window.confirm：支持标题、影响说明、可选二次输入（requireText），
 * 以及处理中态，避免危险操作被重复点击。
 */
export function ConfirmDialog({
    open,
    title,
    description,
    impact,
    confirmText = '确认',
    cancelText = '取消',
    danger = false,
    requireText,
    children,
    onConfirm,
    onClose,
}: {
    open: boolean
    title: string
    description?: string
    impact?: ReactNode
    confirmText?: string
    cancelText?: string
    danger?: boolean
    /** 需要用户手动键入的确认文本（如「删除」「清空回收站」）。 */
    requireText?: string
    children?: ReactNode
    onConfirm: () => void | Promise<void>
    onClose: () => void
}) {
    const [text, setText] = useState('')
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        if (open) {
            setText('')
            setBusy(false)
        }
    }, [open])

    const ok = !requireText || text.trim() === requireText

    const run = async () => {
        if (!ok || busy) return
        setBusy(true)
        try {
            await onConfirm()
        } finally {
            setBusy(false)
        }
    }

    return (
        <AdminModal
            open={open}
            onClose={onClose}
            title={title}
            desc={description}
            footer={
                <>
                    <AButton variant="soft" onClick={onClose} disabled={busy}>
                        {cancelText}
                    </AButton>
                    <AButton variant={danger ? 'danger' : 'primary'} onClick={run} disabled={!ok || busy}>
                        {busy ? '处理中…' : confirmText}
                    </AButton>
                </>
            }
        >
            {impact && (
                <div className="mb-3 rounded-xl border-1.5 border-dashed border-danger/45 bg-danger/10 px-3 py-2 text-[11.5px] leading-relaxed text-ink/80">
                    {impact}
                </div>
            )}
            {children}
            {requireText && (
                <div className="mt-1">
                    <p className="text-[11.5px] leading-relaxed text-ink/70">
                        该操作风险较高，请键入 <span className="font-mono font-semibold text-admin-danger">{requireText}</span> 以确认：
                    </p>
                    <Input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={requireText} className="mt-1.5" />
                </div>
            )}
        </AdminModal>
    )
}

export default ConfirmDialog