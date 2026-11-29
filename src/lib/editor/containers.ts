/**
 * 项目扩展容器语法（design 2.4.2 规则 24/25）。
 *
 * 在 markdown-it.parse() 之前做文本级预处理：把 :::note{...} / :::file{...}
 * 替换成独占一行的占位符，parse 后再由 md-to-sections 还原为 note/file block。
 * 容器内容不参与 Markdown 解析（原样进 note.v / file.url），避免二次转义。
 */

export type ContainerKind = 'note' | 'file'

export type ContainerBlock = {
    kind: ContainerKind
    attrs: Record<string, string>
    body: string
}

export type PreprocessResult = {
    text: string
    containers: ContainerBlock[]
    warnings: { code: string; message: string; level: 'warn' }[]
}

export const CONTAINER_PREFIX = '@@WYX_CONTAINER_'

export function containerPlaceholder(index: number) {
    return `${CONTAINER_PREFIX}${index}@@`
}

/** 解析 `key="value"` / `key='value'` / `key=value`，值内允许空格与转义引号 */
function parseAttrs(raw: string): Record<string, string> {
    const attrs: Record<string, string> = {}
    const re = /([\w-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^\s}]+))/g
    let m: RegExpExecArray | null
    while ((m = re.exec(raw))) {
        const key = m[1]
        const value = m[2] ?? m[3] ?? m[4] ?? ''
        attrs[key] = value.replace(/\\(["'])/g, '$1')
    }
    return attrs
}

/**
 * 扫描 `:::kind{...}` 到独立 `:::` 的区块。
 * 未闭合：整段原样保留并记 CONTAINER_UNCLOSED（warn），不阻断保存。
 */
export function preprocessContainers(input: string): PreprocessResult {
    if (!input.includes(':::')) return { text: input, containers: [], warnings: [] }
    const lines = input.split(/\r?\n/)
    const out: string[] = []
    const containers: ContainerBlock[] = []
    const warnings: PreprocessResult['warnings'] = []

    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i]
        const open = /^:::(note|file)\s*(\{.*\})?\s*$/.exec(line.trim())
        if (!open) {
            out.push(line)
            continue
        }

        const kind = open[1] as ContainerKind
        const attrs = parseAttrs(open[2] ?? '')
        const body: string[] = []
        let closed = false
        let j = i + 1
        for (; j < lines.length; j += 1) {
            if (lines[j].trim() === ':::') {
                closed = true
                break
            }
            body.push(lines[j])
        }

        if (!closed) {
            warnings.push({ level: 'warn', code: 'CONTAINER_UNCLOSED', message: `:::${kind} 容器未闭合，已按普通段落保留` })
            out.push(line)
            continue
        }

        const index = containers.length
        containers.push({ kind, attrs, body: body.join('\n').trim() })
        out.push('', containerPlaceholder(index), '')
        i = j
    }

    return { text: out.join('\n'), containers, warnings }
}

export function readContainerPlaceholder(content: string): number | null {
    const m = new RegExp(`^\\s*${CONTAINER_PREFIX}(\\d+)@@\\s*$`).exec(content)
    return m ? Number(m[1]) : null
}
