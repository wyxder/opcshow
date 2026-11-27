import { useEffect, useState } from 'react'

/**
 * KaTeX 懒加载渲染（design P2-2 / D5）。
 *
 * - 只在 useEffect 内 import：首屏与预渲染都不加载 KaTeX；
 * - 全项目唯一一处 dangerouslySetInnerHTML（KaTeX 输出必须当 HTML 注入）；
 * - 失败降级为 <code>，不让一篇公式渲染失败拖垮整篇。
 */

export function MathBlock({ latex, display }: { latex: string; display?: boolean }) {
    const [html, setHtml] = useState<string | null>(null)
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        let alive = true
        setFailed(false)
        setHtml(null)
        void (async () => {
            try {
                const katex = await import('katex')
                await import('katex/dist/katex.min.css')
                if (!alive) return
                setHtml(katex.default.renderToString(latex, { throwOnError: false, displayMode: display === true }))
            } catch {
                if (alive) setFailed(true)
            }
        })()
        return () => {
            alive = false
        }
    }, [latex, display])

    if (failed) {
        return (
            <code className="rounded bg-ink/[0.06] px-1.5 py-0.5 font-mono text-[0.92em]" title="公式渲染失败">
                {latex}
            </code>
        )
    }

    if (!html) {
        return (
            <span className="math-pending font-mono text-[0.92em] text-ink/60" aria-label="公式加载中">
                {latex}
            </span>
        )
    }

    return (
        <span
            className={display ? 'my-4 block overflow-x-auto text-center' : 'inline'}
            dangerouslySetInnerHTML={{ __html: html }}
        />
    )
}