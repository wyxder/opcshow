/**
 * 简历多格式文本抽取适配器（design.md 2.1.3-(4)）。
 *
 * · txt / md：本地 UTF-8 解码 + 控制字符清洗
 * · pdf：pdfjs 文本层（不做 OCR；扫描件无文本层时如实报错，不编造字段）
 * · docx：mammoth 提取纯文本
 *
 * 重依赖用动态 import + 能力探测：库未安装时能力探测返回 false，抽取抛 UNSUPPORTED_FORMAT，
 * 前端据此禁用按钮并说明原因，绝不伪装成功。
 */
const clean = (s) => String(s ?? '').replace(/\u0000/g, '').replace(/\r\n/g, '\n').trim()

async function loadPdfjs() {
    try {
        const mod = await import('pdfjs-dist/legacy/build/pdf.mjs')
        return mod
    } catch {
        return null
    }
}

async function loadMammoth() {
    try {
        const mod = await import('mammoth')
        return mod.default ?? mod
    } catch {
        return null
    }
}

const unsupported = (msg) => Object.assign(new Error(msg), { status: 415, code: 'UNSUPPORTED_FORMAT' })

/** 能力探测：前端据此决定「选择文件」是否可用，并显示原因。 */
export async function parseCapabilities() {
    const [pdf, docx] = await Promise.all([loadPdfjs().then(Boolean), loadMammoth().then(Boolean)])
    return { txt: true, md: true, pdf, docx }
}

export async function extractText({ fileName, text, fileBase64 }) {
    const ext = String(fileName || '').split('.').pop()?.toLowerCase() || ''
    const buffer = fileBase64 ? Buffer.from(fileBase64, 'base64') : null

    if (['txt', 'md', 'markdown', 'text'].includes(ext)) {
        if (typeof text === 'string' && text.trim()) return { text: clean(text), pages: null, engine: 'local-text' }
        if (buffer) return { text: clean(buffer.toString('utf8')), pages: null, engine: 'local-text' }
        throw Object.assign(new Error('空文件'), { status: 422, code: 'EMPTY_FILE' })
    }

    if (ext === 'pdf') {
        if (!buffer) throw unsupported('PDF 需要上传文件内容（base64）')
        const pdfjs = await loadPdfjs()
        if (!pdfjs) throw unsupported('PDF 解析库（pdfjs-dist）未安装，暂无法解析 PDF')
        const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), disableWorker: true }).promise
        const pages = []
        for (let i = 1; i <= doc.numPages; i += 1) {
            const page = await doc.getPage(i)
            const content = await page.getTextContent()
            pages.push(content.items.map((it) => it.str).join(''))
        }
        const joined = clean(pages.join('\n'))
        if (!joined) throw unsupported('该 PDF 为扫描件，无文本层，暂无法解析')
        return { text: joined, pages: doc.numPages, engine: 'pdfjs' }
    }

    if (ext === 'docx') {
        if (!buffer) throw unsupported('DOCX 需要上传文件内容（base64）')
        const mammoth = await loadMammoth()
        if (!mammoth) throw unsupported('DOCX 解析库（mammoth）未安装，暂无法解析 DOCX')
        const out = await mammoth.extractRawText({ buffer })
        const joined = clean(out?.value)
        if (!joined) throw unsupported('DOCX 未提取到文本')
        return { text: joined, pages: null, engine: 'mammoth' }
    }

    throw unsupported(`暂不支持的文件格式：${ext || '未知'}`)
}