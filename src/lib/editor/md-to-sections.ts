/**
 * Markdown → Section[]（design P1-1）。
 *
 * 只调用 markdown-it 的 parse() 取 token 流，禁止 render()：前台渲染由
 * BlockView 负责，转换器不做 HTML。
 */
import MarkdownIt from 'markdown-it'
import type { Block, Section, Sub } from '@/data/articles'
import { normalizeTable } from './normalize'
import { preprocessContainers, readContainerPlaceholder } from './containers'

export type ConvertWarning = {
    level: 'info' | 'warn' | 'error'
    code: string
    message: string
    path?: string
}

export type ConvertResult<T> = { value: T; warnings: ConvertWarning[] }

type Tok = {
    type: string
    tag: string
    content: string
    children: Tok[] | null
    attrs: [string, string][] | null
    info: string
    markup: string
    hidden: boolean
    level: number
}

const parser = new MarkdownIt({ html: false, linkify: false, typographer: false })
// Paragraphs retain their Markdown source; only standalone images and captions
// need inline tokens here. Avoid parsing every emphasis/link twice on large input.
parser.core.ruler.at('inline', (state) => {
    for (const token of state.tokens) {
        if (token.type !== 'inline') continue
        token.children = []
        if (/^[!*_]/.test(token.content.trim())) parser.inline.parse(token.content, state.md, state.env, token.children)
    }
})

const IMAGE_PROTOCOL = /^(https?:\/\/|\/)/i

function attr(token: Tok, name: string): string {
    const found = token.attrs?.find(([k]) => k === name)
    return found?.[1] ?? ''
}

function stripFrontmatter(source: string) {
    const text = source.replace(/^\uFEFF/, '')
    if (!/^---\s*\r?\n/.test(text)) return text
    const end = text.indexOf('\n---', 4)
    if (end === -1) return text
    return text.slice(end + 4).replace(/^[^\n]*\n?/, '')
}

function isDisplayMath(content: string) {
    const t = content.trim()
    return t.startsWith('$$') && t.endsWith('$$') && t.length > 4
}

function imageOnly(children: Tok[] | null): Tok | null {
    if (!children) return null
    const meaningful = children.filter((c) => !(c.type === 'text' && c.content.trim() === '') && c.type !== 'softbreak')
    if (meaningful.length === 1 && meaningful[0].type === 'image') return meaningful[0]
    return null
}

function singleEmphasis(children: Tok[] | null): string | null {
    if (!children) return null
    const meaningful = children.filter((c) => !(c.type === 'text' && c.content.trim() === ''))
    if (meaningful.length !== 3) return null
    if (meaningful[0].type !== 'em_open' || meaningful[2].type !== 'em_close') return null
    return meaningful[1].content
}

function flattenListItem(tokens: Tok[], start: number): { content: string; end: number } {
    let i = start
    const parts: string[] = []
    while (i < tokens.length && tokens[i].type !== 'list_item_close') {
        const token = tokens[i]
        if (token.type === 'inline') {
            parts.push(token.content.trim())
        } else if (token.type === 'bullet_list_open' || token.type === 'ordered_list_open') {
            const nested = flattenList(tokens, i)
            parts.push(nested.items.map((item) => `  ${item}`).join('\n'))
            i = nested.end
            continue
        }
        i += 1
    }
    const content = parts
        .join(' ')
        .replace(/^\[[ xX]\]\s+/, '')
        .trim()
    return { content, end: i }
}

function flattenList(tokens: Tok[], start: number): { items: string[]; ordered: boolean; end: number } {
    const ordered = tokens[start].type === 'ordered_list_open'
    const items: string[] = []
    let i = start + 1
    while (i < tokens.length) {
        const token = tokens[i]
        if (token.type === 'bullet_list_close' || token.type === 'ordered_list_close') break
        if (token.type === 'list_item_open') {
            const item = flattenListItem(tokens, i + 1)
            if (item.content) items.push(item.content)
            i = item.end + 1
            continue
        }
        i += 1
    }
    return { items, ordered, end: i }
}

function parseTable(tokens: Tok[], start: number): { block: Block; end: number } {
    const head: string[] = []
    const rows: string[][] = []
    let inHead = false
    let row: string[] = []
    let i = start

    while (i < tokens.length && tokens[i].type !== 'table_close') {
        const token = tokens[i]
        if (token.type === 'thead_open') inHead = true
        if (token.type === 'thead_close') inHead = false
        if (token.type === 'tr_open') row = []
        if (token.type === 'tr_close') {
            if (inHead) head.push(...row)
            else rows.push([...row])
        }
        if (token.type === 'inline') row.push(token.content.trim())
        i += 1
    }

    const normalized = normalizeTable(head, rows)
    return { block: { t: 'table', head: normalized.head, rows: normalized.rows }, end: i }
}

function assignIds(sections: Section[], existing?: Section[]) {
    const sectionIds = new Map<string, string>()
    const subIds = new Map<string, string>()
    for (const section of existing ?? []) {
        if (!sectionIds.has(section.title)) sectionIds.set(section.title, section.id)
        for (const sub of section.subs) {
            const key = `${section.title}\u0000${sub.title}`
            if (!subIds.has(key)) subIds.set(key, sub.id)
        }
    }

    const used = new Set<string>()
    sections.forEach((section, index) => {
        const fallback = `s${index + 1}`
        const mapped = sectionIds.get(section.title)
        section.id = mapped && !used.has(mapped) ? mapped : fallback
        used.add(section.id)
        section.subs.forEach((sub, subIndex) => {
            const key = `${section.title}\u0000${sub.title}`
            sub.id = subIds.get(key) ?? `${section.id}-${subIndex + 1}`
        })
    })
}

export function markdownToSections(
    source: string,
    options: { existing?: Section[] } = {},
): { sections: Section[]; warnings: ConvertWarning[] } {
    const warnings: ConvertWarning[] = []
    const pre = preprocessContainers(stripFrontmatter(source))
    warnings.push(...pre.warnings)
    const tokens = parser.parse(pre.text, {}) as unknown as Tok[]

    const sections: Section[] = []
    let currentSection: Section | null = null
    let currentSub: Sub | null = null
    const hasH2 = tokens.some((t) => t.type === 'heading_open' && t.tag === 'h2')

    const ensureSection = () => {
        if (currentSection) return currentSection
        currentSection = { id: '', title: '正文', subs: [] }
        sections.push(currentSection)
        return currentSection
    }
    const ensureSub = () => {
        if (currentSub) return currentSub
        const section = ensureSection()
        currentSub = { id: '', title: '', blocks: [] }
        section.subs.push(currentSub)
        return currentSub
    }
    const pushBlock = (block: Block) => {
        if (currentSub) {
            currentSub.blocks.push(block)
            return
        }
        if (currentSection && !currentSection.lead && block.t === 'p') {
            currentSection.lead = block.v
            return
        }
        ensureSub().blocks.push(block)
    }

    let i = 0
    while (i < tokens.length) {
        const token = tokens[i]

        if (token.type === 'heading_open') {
            const title = tokens[i + 1]?.content.trim() ?? ''
            const level = Number(token.tag.slice(1))
            if (level === 1 && hasH2) {
                warnings.push({ level: 'info', code: 'H1_AS_TITLE', message: '一级标题已作为文章标题处理，不进入正文结构' })
            } else if (level <= 2) {
                currentSection = { id: '', title, subs: [] }
                sections.push(currentSection)
                currentSub = null
            } else if (level === 3) {
                const section = ensureSection()
                currentSub = { id: '', title, blocks: [] }
                section.subs.push(currentSub)
            } else {
                warnings.push({ level: 'warn', code: 'DEEP_HEADING_FLATTENED', message: `h${level} 已降级为段落：${title}` })
                pushBlock({ t: 'p', v: title })
            }
            i += 3
            continue
        }

        if (token.type === 'paragraph_open') {
            const inline = tokens[i + 1]
            const content = inline?.content ?? ''

            const containerIndex = readContainerPlaceholder(content)
            if (containerIndex !== null) {
                const container = pre.containers[containerIndex]
                if (container?.kind === 'note') {
                    pushBlock({ t: 'note', title: container.attrs.title ?? '', v: container.body })
                } else if (container?.kind === 'file') {
                    pushBlock({ t: 'file', name: container.attrs.name ?? '附件', url: container.body, size: container.attrs.size })
                }
                i += 3
                continue
            }

            const image = imageOnly(inline?.children ?? null)
            if (image) {
                const src = attr(image, 'src')
                const alt = attr(image, 'alt') || image.content
                if (!IMAGE_PROTOCOL.test(src)) {
                    warnings.push({ level: 'error', code: 'IMAGE_SRC_UNSAFE', message: `图片地址不合法：${src || '(空)'}` })
                } else {
                    const nextInline = tokens[i + 4]
                    const caption = tokens[i + 3]?.type === 'paragraph_open' ? singleEmphasis(nextInline?.children ?? null) : null
                    pushBlock({ t: 'img', src, alt, ...(caption ? { caption } : {}) })
                    if (caption) {
                        i += 6
                        continue
                    }
                }
                i += 3
                continue
            }

            if (isDisplayMath(content)) {
                pushBlock({ t: 'math', latex: content.trim().slice(2, -2).trim(), display: true })
                i += 3
                continue
            }

            if (/<\/?[a-z][a-z0-9-]*(\s|>|\/)/i.test(content)) {
                warnings.push({ level: 'warn', code: 'HTML_BLOCK_AS_CODE', message: '原始 HTML 已作为代码块保留，不会被执行' })
                pushBlock({ t: 'code', lang: 'html', v: content })
                i += 3
                continue
            }

            pushBlock({ t: 'p', v: content })
            i += 3
            continue
        }

        if (token.type === 'fence' || token.type === 'code_block') {
            const lang = token.type === 'fence' ? (token.info.trim().split(/\s+/)[0] ?? '') : ''
            pushBlock({ t: 'code', lang, v: token.content.replace(/\n$/, '') })
            i += 1
            continue
        }

        if (token.type === 'blockquote_open') {
            const parts: string[] = []
            let j = i + 1
            while (j < tokens.length && tokens[j].type !== 'blockquote_close') {
                if (tokens[j].type === 'inline') parts.push(tokens[j].content.trim())
                j += 1
            }
            if (parts.length) pushBlock({ t: 'quote', v: parts.join('\n\n') })
            i = j + 1
            continue
        }

        if (token.type === 'bullet_list_open' || token.type === 'ordered_list_open') {
            const list = flattenList(tokens, i)
            pushBlock({ t: 'list', items: list.items, ...(list.ordered ? { ordered: true } : {}) })
            i = list.end + 1
            continue
        }

        if (token.type === 'table_open') {
            const table = parseTable(tokens, i)
            pushBlock(table.block)
            i = table.end + 1
            continue
        }

        if (token.type === 'hr') {
            pushBlock({ t: 'hr' })
            i += 1
            continue
        }

        if (token.type === 'html_block') {
            warnings.push({ level: 'warn', code: 'HTML_BLOCK_AS_CODE', message: '原始 HTML 已作为代码块保留，不会被执行' })
            pushBlock({ t: 'code', lang: 'html', v: token.content.replace(/\n$/, '') })
            i += 1
            continue
        }

        i += 1
    }

    const nonEmpty = sections.filter((s) => s.title.trim() || s.subs.length)
    assignIds(nonEmpty, options.existing)
    return { sections: nonEmpty, warnings }
}
