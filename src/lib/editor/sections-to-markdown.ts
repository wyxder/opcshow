/**
 * Section[] → Markdown（design P1-2）。
 *
 * 标题层级固定从 `##` 起（`#` 留给文章标题）；note/file 使用项目扩展容器语法，
 * 不能用 `>` 引用降级，否则每次保存都会削弱结构。
 */
import type { Block, Section } from '@/data/articles'
import type { ConvertWarning } from './md-to-sections'

export type SerializeResult = { markdown: string; warnings: ConvertWarning[] }

const FENCE = '```'

function fenceFor(content: string) {
    const runs = content.match(/`{3,}/g) ?? []
    const longest = runs.reduce((max, run) => Math.max(max, run.length), 2)
    return '`'.repeat(Math.max(3, longest + 1))
}

function escapeTable(text: string) {
    return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function quoteBlock(text: string) {
    return text
        .split(/\r?\n/)
        .map((line) => `> ${line}`.trimEnd())
        .join('\n')
}

function attrEscape(value: string) {
    return value.replace(/"/g, '\\"')
}

function serializeBlock(block: Block, warnings: ConvertWarning[], path: string): string {
    switch (block.t) {
        case 'p':
            return block.v
        case 'code': {
            const fence = fenceFor(block.v)
            return `${fence}${block.lang}\n${block.v}\n${fence}`
        }
        case 'quote':
            return quoteBlock(block.v)
        case 'list':
            return block.items.map((item, i) => `${block.ordered ? `${i + 1}.` : '-'} ${item}`).join('\n')
        case 'note':
            return `:::note{title="${attrEscape(block.title)}"}\n${block.v}\n:::`
        case 'file':
            return `:::file{name="${attrEscape(block.name)}"${block.size ? ` size="${attrEscape(block.size)}"` : ''}}\n${block.url}\n:::`
        case 'table': {
            const head = block.head.length ? block.head : ['']
            if (!block.head.length) {
                warnings.push({ level: 'warn', code: 'EMPTY_HEAD_PADDED', message: '表格缺少表头，已用空列占位', path })
            }
            const cols = head.length
            const header = `| ${head.map(escapeTable).join(' | ')} |`
            const divider = `| ${head.map(() => '---').join(' | ')} |`
            const rows = block.rows.map((row) => {
                const cells = row.slice(0, cols)
                while (cells.length < cols) cells.push('')
                return `| ${cells.map(escapeTable).join(' | ')} |`
            })
            return [header, divider, ...rows].join('\n')
        }
        case 'img': {
            const image = `![${block.alt ?? ''}](${block.src})`
            return block.caption ? `${image}\n\n*${block.caption}*` : image
        }
        case 'math':
            return block.display === false ? `$${block.latex}$` : `$$\n${block.latex}\n$$`
        case 'hr':
            return '---'
        default: {
            const unknown = block as { t?: string }
            warnings.push({ level: 'error', code: 'UNKNOWN_BLOCK', message: `不支持的内容节点：${unknown.t ?? 'unknown'}`, path })
            return ''
        }
    }
}

export function sectionsToMarkdown(sections: Section[]): SerializeResult {
    const warnings: ConvertWarning[] = []
    const chunks: string[] = []

    sections.forEach((section, sectionIndex) => {
        if (section.title.trim()) chunks.push(`## ${section.title}`)
        if (section.lead) chunks.push(section.lead)

        section.subs.forEach((sub, subIndex) => {
            if (sub.title.trim()) chunks.push(`### ${sub.title}`)
            sub.blocks.forEach((block, blockIndex) => {
                const rendered = serializeBlock(block, warnings, `s${sectionIndex + 1}-${subIndex + 1}-b${blockIndex + 1}`)
                if (rendered) chunks.push(rendered)
            })
        })
    })

    return { markdown: chunks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim(), warnings }
}

/** 附件扩展名白名单：与 Markdown 导入时的识别口径一致。 */
export const ATTACHMENT_EXTENSIONS = ['pdf', 'zip', 'docx', 'xlsx', 'pptx', 'md', 'txt', 'csv', 'py', 'fig']

export { FENCE }