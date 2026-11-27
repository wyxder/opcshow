import { Check, Copy, Download, FileText } from 'lucide-react'
import { Fragment, useMemo, useState, type ReactNode } from 'react'
import type { Block } from '@/data/articles'
import { resolveDownload } from '@/services/files'
import { splitTokenLines, tokenize, languageLabel } from '@/lib/highlight'
import { MathBlock } from './MathBlock'

/**
 * 前台阅读页与后台预览共用的唯一渲染实现（design P2-1 / D9）。
 * 任何新 Block 类型都必须在这里加分支；scripts/prerender.mjs 是第二套实现，需同步。
 */

export function CodeBlock({ block }: { block: Extract<Block, { t: 'code' }> }) {
    const [copied, setCopied] = useState(false)
    const lines = useMemo(() => splitTokenLines(tokenize(block.v, block.lang)), [block.v, block.lang])
    const label = languageLabel(block.lang)

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(block.v)
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1600)
        } catch {
            /* clipboard blocked */
        }
    }

    return (
        <div className="my-5 overflow-hidden rounded-xl border border-ink/15 bg-[#0d1117] shadow-[0_10px_30px_-24px_rgba(0,0,0,0.6)]">
            <div className="flex h-9 items-center justify-between gap-3 border-b border-white/[0.08] bg-white/[0.03] px-3 sm:h-10">
                <span className="flex min-w-0 items-center gap-2">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#79c0ff]" />
                    <span className="truncate font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-white/50">
                        {label}
                    </span>
                </span>
                <button
                    onClick={copy}
                    aria-label={copied ? '已复制代码' : '复制代码'}
                    className="flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-1 font-mono text-[10px] text-white/45 transition hover:bg-white/[0.06] hover:text-white"
                >
                    {copied ? <Check size={11} /> : <Copy size={11} />}
                    <span className="hidden sm:inline">{copied ? '已复制' : '复制'}</span>
                </button>
            </div>

            <div className="code-scroll overflow-x-auto overscroll-x-contain">
                <pre className="m-0 min-w-max py-3 font-mono text-[11px] leading-[1.8] text-[#e6edf3] [font-variant-ligatures:none] sm:py-3.5 sm:text-[12.5px]">
                    <code className="block">
                        {lines.map((tokens, i) => (
                            <span key={i} className="flex min-h-[1.8em]">
                                <span className="w-7 shrink-0 select-none pr-2 text-right text-[10px] leading-[inherit] text-white/20 sm:w-9 sm:pr-3">
                                    {i + 1}
                                </span>
                                <span className="whitespace-pre pr-5">
                                    {tokens.map((token, j) => (
                                        <span key={j} className={token.type === 'plain' ? undefined : `code-tok-${token.type}`}>
                                            {token.text}
                                        </span>
                                    ))}
                                </span>
                            </span>
                        ))}
                    </code>
                </pre>
            </div>
        </div>
    )
}

/* ------------------------------- inline 子集 ------------------------------- */

const INLINE_PATTERN = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|\[[^\]\n]+\]\([^)\n]+\)|\$[^$\n]+\$)/g

function safeHref(href: string) {
    return /^(https?:\/\/|mailto:|\/)/i.test(href) ? href : null
}

/** 行内 Markdown 子集：**粗** / *斜* / `代码` / [链接](url) / $公式$，不支持嵌套。 */
export function InlineText({ text }: { text: string }) {
    if (!/[*_`[$]/.test(text)) return <Fragment>{text}</Fragment>

    const nodes: ReactNode[] = []
    let last = 0
    let match: RegExpExecArray | null
    INLINE_PATTERN.lastIndex = 0

    while ((match = INLINE_PATTERN.exec(text))) {
        if (match.index > last) nodes.push(text.slice(last, match.index))
        const raw = match[0]
        const key = `${match.index}-${raw.length}`
        last = match.index + raw.length

        if (raw.startsWith('**')) {
            nodes.push(<strong key={key}>{raw.slice(2, -2)}</strong>)
        } else if (raw.startsWith('`')) {
            nodes.push(
                <code key={key} className="rounded bg-ink/[0.07] px-1 py-0.5 font-mono text-[0.9em]">
                    {raw.slice(1, -1)}
                </code>,
            )
        } else if (raw.startsWith('[')) {
            const split = raw.indexOf('](')
            const label = raw.slice(1, split)
            const href = safeHref(raw.slice(split + 2, -1))
            nodes.push(
                href ? (
                    <a key={key} href={href} target="_blank" rel="noreferrer" className="underline decoration-ink/30 underline-offset-2 hover:decoration-ink">
                        {label}
                    </a>
                ) : (
                    <Fragment key={key}>{label}</Fragment>
                ),
            )
        } else if (raw.startsWith('$')) {
            nodes.push(<MathBlock key={key} latex={raw.slice(1, -1)} />)
        } else if (raw.startsWith('*') || raw.startsWith('_')) {
            nodes.push(<em key={key}>{raw.slice(1, -1)}</em>)
        }
    }

    if (last < text.length) nodes.push(text.slice(last))
    return <Fragment>{nodes}</Fragment>
}

function FileCard({ block }: { block: Extract<Block, { t: 'file' }> }) {
    const download = resolveDownload({ id: '', name: block.name, url: block.url })
    return (
        <div className="my-5 flex flex-wrap items-center gap-3 rounded-xl border-1.5 border-ink/15 bg-cream px-3.5 py-3">
            <FileText size={16} className="shrink-0 text-ink/50" />
            <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold text-ink">{block.name}</p>
                {block.size && <p className="mt-0.5 font-mono text-[9.5px] tracking-wide text-ink/45">{block.size}</p>}
            </div>
            {download.ok ? (
                <a
                    href={download.href}
                    download
                    className="flex shrink-0 items-center gap-1.5 rounded-full border-1.5 border-ink px-3 py-1.5 text-[11px] transition hover:bg-lime/30"
                >
                    <Download size={11} /> 下载
                </a>
            ) : (
                <span className="shrink-0 text-[10px] text-ink/45">{download.reason}</span>
            )}
        </div>
    )
}

export function BlockView({ block }: { block: Block }) {
    if (!block || typeof block !== 'object') {
        return <pre className="my-3 text-[11px] text-admin-danger">内容节点为空</pre>
    }

    switch (block.t) {
        case 'p':
            return (
                <p>
                    <InlineText text={block.v} />
                </p>
            )
        case 'code':
            return <CodeBlock block={block} />
        case 'quote':
            return (
                <blockquote>
                    <InlineText text={block.v} />
                </blockquote>
            )
        case 'list':
            return block.ordered ? (
                <ol className="my-4 list-decimal space-y-1.5 pl-6">
                    {block.items.map((item, i) => (
                        <li key={i} className="text-[13.5px] leading-[1.85] text-ink-soft sm:text-[14px]">
                            <InlineText text={item} />
                        </li>
                    ))}
                </ol>
            ) : (
                <ul className="my-4 space-y-1.5 pl-1">
                    {block.items.map((item, i) => (
                        <li key={i} className="flex gap-2 sm:gap-2.5">
                            <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rotate-45 bg-lime" />
                            <span className="text-[13.5px] leading-[1.85] text-ink-soft sm:text-[14px]">
                                <InlineText text={item} />
                            </span>
                        </li>
                    ))}
                </ul>
            )
        case 'note':
            return (
                <div className="my-5 rounded-xl border-1.5 border-ink/15 border-l-[5px] border-l-coral bg-cream px-3 py-3 sm:px-4 [&_p]:mb-0">
                    <p className="font-mono text-[9px] tracking-[0.16em] text-coral">{block.title.toUpperCase()}</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-ink/75">
                        <InlineText text={block.v} />
                    </p>
                </div>
            )
        case 'table':
            return (
                <div className="my-5 overflow-x-auto rounded-xl border-1.5 border-ink/15">
                    <table className="w-full border-collapse text-left text-[11.5px] sm:text-[12px]">
                        <thead>
                            <tr className="bg-ink text-paper">
                                {block.head.map((h, i) => (
                                    <th key={`${h}-${i}`} className="whitespace-nowrap px-2.5 py-2 font-mono text-[9.5px] font-medium tracking-wide sm:px-3">
                                        <InlineText text={h} />
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {block.rows.map((row, i) => (
                                <tr key={i} className={i % 2 === 1 ? 'bg-paper/60' : undefined}>
                                    {row.map((c, j) => (
                                        <td key={j} className={j === 0 ? 'px-2.5 py-2 font-medium sm:px-3' : 'px-2.5 py-2 sm:px-3'}>
                                            <InlineText text={c} />
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )
        case 'img':
            return (
                <figure className="my-5">
                    <img
                        src={block.src}
                        alt={block.alt ?? ''}
                        loading="lazy"
                        className="w-full rounded-xl border-1.5 border-ink/15"
                        style={block.width && block.height ? { aspectRatio: `${block.width} / ${block.height}` } : undefined}
                    />
                    {block.caption && (
                        <figcaption className="mt-2 text-center font-mono text-[10px] tracking-wide text-ink/50">{block.caption}</figcaption>
                    )}
                </figure>
            )
        case 'file':
            return <FileCard block={block} />
        case 'math':
            return <MathBlock latex={block.latex} display={block.display} />
        case 'hr':
            return <hr className="my-8 border-ink/15" />
        default: {
            const unknown = block as { t?: string }
            return (
                <pre className="my-3 overflow-x-auto rounded-lg border border-admin-danger/30 bg-admin-danger/5 px-3 py-2 text-[11px] text-admin-danger">
                    {`不支持的内容节点：${unknown.t ?? JSON.stringify(block)}`}
                </pre>
            )
        }
    }
}