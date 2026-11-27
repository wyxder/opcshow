/**
 * 编辑器侧的零依赖纯函数（design P1-4）。
 * 不访问 DOM、不 import 任何第三方库，可被 Node 侧脚本直接打包。
 */
import type { Section } from '@/data/articles'

/** 列数对齐：不足补空串，超出截断到表头长度。 */
export function normalizeTable(head: string[], rows: string[][]): { head: string[]; rows: string[][] } {
    const cols = head.length
    const normalized = rows.map((row) => {
        const next = row.slice(0, cols).map((c) => c.trim())
        while (next.length < cols) next.push('')
        return next
    })
    return { head: head.map((h) => h.trim()), rows: normalized }
}

export type InlineSegment = { type: 'text' | 'math'; value: string }

/**
 * 按 `$...$` 切分行内公式；支持 `\$` 转义，跳过行内代码中的 `$`。
 * 不含 `$` 时零开销返回单段。
 */
export function sliceInlineMath(text: string): InlineSegment[] {
    if (!text.includes('$')) return [{ type: 'text', value: text }]

    const segments: InlineSegment[] = []
    let buffer = ''
    let inCode = false
    let i = 0

    while (i < text.length) {
        const ch = text[i]
        if (ch === '\\' && text[i + 1] === '$') {
            buffer += '$'
            i += 2
            continue
        }
        if (ch === '`') {
            inCode = !inCode
            buffer += ch
            i += 1
            continue
        }
        if (ch === '$' && !inCode) {
            const end = text.indexOf('$', i + 1)
            if (end > i + 1) {
                if (buffer) {
                    segments.push({ type: 'text', value: buffer })
                    buffer = ''
                }
                segments.push({ type: 'math', value: text.slice(i + 1, end) })
                i = end + 1
                continue
            }
        }
        buffer += ch
        i += 1
    }
    if (buffer) segments.push({ type: 'text', value: buffer })
    return segments
}

/** CJK 每字计 1，英文按词计 1；代码与表格同样计入。 */
export function estimateWords(sections: Section[]): number {
    let count = 0
    const add = (text: string) => {
        const cjk = (text.match(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) ?? []).length
        const words = (text.replace(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, ' ').match(/[A-Za-z0-9_]+/g) ?? []).length
        count += cjk + words
    }

    for (const section of sections) {
        add(section.title)
        if (section.lead) add(section.lead)
        for (const sub of section.subs) {
            add(sub.title)
            for (const block of sub.blocks) {
                if (block.t === 'p' || block.t === 'quote' || block.t === 'note') add(block.v)
                else if (block.t === 'code') add(block.v)
                else if (block.t === 'list') block.items.forEach(add)
                else if (block.t === 'table') {
                    block.head.forEach(add)
                    block.rows.forEach((row) => row.forEach(add))
                }
            }
        }
    }
    return count
}