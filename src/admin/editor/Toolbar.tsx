import {
    Bold,
    Code,
    Code2,
    ImagePlus,
    Italic,
    Link2,
    List,
    ListOrdered,
    Minus,
    Paperclip,
    Sigma,
    Table,
    Upload,
} from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import type { UploadAdapter } from '@/lib/editor/upload'

/**
 * Markdown 工具栏（design P3-4）。
 * 只发命令，不直接操作 CodeMirror：插入/包裹全部走 SourcePane 的 imperative handle。
 */

type Props = {
    disabled?: boolean
    uploader?: UploadAdapter
    onInsert: (text: string) => void
    onWrap: (before: string, after: string) => void
    onFiles: (files: File[]) => void
}

type Action = {
    key: string
    label: string
    hint?: string
    icon: ReactNode
    run: () => void
}

const IMAGE_URL = /^(https?:\/\/|\/)/i

export function Toolbar({ disabled, uploader, onInsert, onWrap, onFiles }: Props) {
    const imageInput = useRef<HTMLInputElement>(null)
    const fileInput = useRef<HTMLInputElement>(null)
    const [focusIndex, setFocusIndex] = useState(0)
    const buttonRefs = useRef<(HTMLButtonElement | null)[]>([])

    const insertImageUrl = () => {
        const url = window.prompt('输入图片地址（https:// 或 / 开头）')
        if (!url) return
        if (!IMAGE_URL.test(url.trim())) {
            window.alert('图片地址必须以 http(s):// 或 / 开头')
            return
        }
        onInsert(`![](${url.trim()})`)
    }

    const insertTable = () => {
        const rows = ['| 列 1 | 列 2 | 列 3 |', '| --- | --- | --- |', '|  |  |  |', '|  |  |  |']
        onInsert(`\n${rows.join('\n')}\n`)
    }

    const groups: { key: string; actions: Action[] }[] = [
        {
            key: 'inline',
            actions: [
                { key: 'bold', label: '加粗', hint: 'Ctrl+B', icon: <Bold size={13} />, run: () => onWrap('**', '**') },
                { key: 'italic', label: '斜体', hint: 'Ctrl+I', icon: <Italic size={13} />, run: () => onWrap('*', '*') },
                { key: 'link', label: '链接', icon: <Link2 size={13} />, run: () => onWrap('[', '](https://)') },
                { key: 'inline-code', label: '行内代码', icon: <Code size={13} />, run: () => onWrap('`', '`') },
            ],
        },
        {
            key: 'block',
            actions: [
                { key: 'code-block', label: '代码块', icon: <Code2 size={13} />, run: () => onInsert('\n```js\n\n```\n') },
                { key: 'table', label: '插入表格', icon: <Table size={13} />, run: insertTable },
                { key: 'math-block', label: '公式', hint: 'KaTeX', icon: <Sigma size={13} />, run: () => onInsert('\n$$\n\n$$\n') },
                { key: 'hr', label: '分隔线', icon: <Minus size={13} />, run: () => onInsert('\n---\n') },
                { key: 'list', label: '无序列表', icon: <List size={13} />, run: () => onInsert('- ') },
                { key: 'ordered-list', label: '有序列表', icon: <ListOrdered size={13} />, run: () => onInsert('1. ') },
            ],
        },
        {
            key: 'media',
            actions: [
                {
                    key: 'image-local',
                    label: '插入图片（本地）',
                    icon: <ImagePlus size={13} />,
                    run: () => imageInput.current?.click(),
                },
                { key: 'image-url', label: '插入图片（URL）', icon: <Upload size={13} />, run: insertImageUrl },
                { key: 'file', label: '插入附件', icon: <Paperclip size={13} />, run: () => fileInput.current?.click() },
            ],
        },
    ]

    const all = groups.flatMap((g) => g.actions)

    const onKeyDown = (event: React.KeyboardEvent) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') return
        event.preventDefault()
        let next = focusIndex
        if (event.key === 'ArrowRight') next = (focusIndex + 1) % all.length
        if (event.key === 'ArrowLeft') next = (focusIndex - 1 + all.length) % all.length
        if (event.key === 'Home') next = 0
        if (event.key === 'End') next = all.length - 1
        setFocusIndex(next)
        buttonRefs.current[next]?.focus()
    }

    let index = -1

    return (
        <div
            role="toolbar"
            aria-label="Markdown 工具栏"
            onKeyDown={onKeyDown}
            className="flex flex-wrap items-center gap-1 overflow-x-auto border-b border-ink/15 bg-paper/70 px-2 py-1.5"
        >
            <input
                ref={imageInput}
                type="file"
                accept={uploader?.accept ?? 'image/png,image/jpeg,image/webp,image/avif'}
                multiple
                className="hidden"
                onChange={(e) => {
                    const files = Array.from(e.target.files ?? [])
                    if (files.length) onFiles(files)
                    e.target.value = ''
                }}
            />
            <input
                ref={fileInput}
                type="file"
                accept={uploader?.accept}
                className="hidden"
                onChange={(e) => {
                    const files = Array.from(e.target.files ?? [])
                    if (files.length) onFiles(files)
                    e.target.value = ''
                }}
            />
            {groups.map((group, groupIndex) => (
                <div key={group.key} className="flex items-center gap-0.5">
                    {groupIndex > 0 && <span className="mx-1 h-4 w-px bg-ink/15" aria-hidden />}
                    {group.actions.map((action) => {
                        index += 1
                        const current = index
                        return (
                            <button
                                key={action.key}
                                ref={(node) => {
                                    buttonRefs.current[current] = node
                                }}
                                type="button"
                                tabIndex={focusIndex === current ? 0 : -1}
                                disabled={disabled}
                                aria-label={action.hint ? `${action.label}（${action.hint}）` : action.label}
                                title={action.hint ? `${action.label} · ${action.hint}` : action.label}
                                onFocus={() => setFocusIndex(current)}
                                onClick={action.run}
                                className="flex h-7 w-7 items-center justify-center rounded-md text-ink/65 transition hover:bg-lime/30 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                {action.icon}
                            </button>
                        )
                    })}
                </div>
            ))}
        </div>
    )
}