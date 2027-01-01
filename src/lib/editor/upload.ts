/**
 * 编辑器上传适配器（design P3-5 / D4）。
 *
 * 复用服务端已有的签名直传链路：POST /api/files/sign → PUT uploadUrl → POST /api/files。
 * 图片上传成功后置为 public（D4-a），附件保持 private；SVG 只能作为附件（D4-b）。
 */
import { compressToBlob, formatBytes } from '@/lib/image'
import { requestUploadTicket, setVisibility, uploadToTicket, type UploadTicket } from '@/services/files'
import { ApiError } from '@/services/http'
import { serverConfig } from '@/services/config'

export type UploadedMedia = {
    id: string
    name: string
    url: string
    size: string
    kind: 'image' | 'file' | 'audio'
}

export type UploadErrorCode =
    | 'UNSUPPORTED_TYPE'
    | 'TOO_LARGE'
    | 'UPLOAD_FAILED'
    | 'SIGN_EXPIRED'
    | 'AUTH_REQUIRED'
    | 'COMPRESS_FAILED'
    | 'NOT_CONFIGURED'

export class UploadError extends Error {
    constructor(
        message: string,
        readonly code: UploadErrorCode,
    ) {
        super(message)
        this.name = 'UploadError'
    }
}

export type UploadProgress = {
    file: File
    index: number
    total: number
    status: 'pending' | 'uploading' | 'done' | 'failed'
    attempt?: number
    message?: string
}

export type UploadAdapter = {
    accept: string
    maxBytes: number
    upload: (files: File[], onProgress?: (p: UploadProgress) => void) => Promise<UploadedMedia[]>
}

export const AUDIO_ACCEPT = 'audio/mpeg,audio/wav,audio/mp4,audio/x-m4a,audio/ogg,audio/flac,.mp3,.wav,.m4a,.ogg,.flac'

const ALLOWED_EXT = ['pdf', 'md', 'zip', 'xlsx', 'fig', 'py', 'csv', 'pptx', 'docx', 'html', 'txt', 'png', 'jpg', 'jpeg', 'webp', 'avif', 'svg', 'mp3', 'wav', 'm4a', 'ogg', 'flac']
const IMAGE_EXT = ['png', 'jpg', 'webp', 'avif']
/** 音乐盒等场景直传的音频；默认保持私密，只有 audioPublic 时才对访客可见 */
const AUDIO_EXT = ['mp3', 'wav', 'm4a', 'ogg', 'flac']
const FALLBACK_MAX_BYTES = 50 * 1024 * 1024
const COMPRESS_THRESHOLD = 1024 * 1024
const CONCURRENCY = 2

export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/avif'
export const FILE_ACCEPT =
    'application/pdf,.md,.zip,.xlsx,.fig,.py,.csv,.pptx,.docx,.html,.txt,image/png,image/jpeg,image/webp,image/avif,.svg'

function extOf(name: string) {
    const m = /\.([^.]+)$/.exec(name.toLowerCase())
    return m?.[1] ?? ''
}

/** iPhone 照片常见 .jpeg：服务端白名单只有 jpg，签名前归一，避免 422。 */
function normalizeFile(file: File): File {
    const ext = extOf(file.name)
    if (ext === 'jpeg') {
        const name = file.name.replace(/\.jpeg$/i, '.jpg')
        return new File([file], name, { type: file.type || 'image/jpeg' })
    }
    return file
}

function statusOf(err: unknown): number | undefined {
    if (err instanceof ApiError) return err.status
    const match = /HTTP (\d{3})/.exec((err as Error)?.message ?? '')
    return match ? Number(match[1]) : undefined
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function signAndUpload(file: File, category: string): Promise<{ ticket: UploadTicket; uploaded: { id: string; url: string; size: string } }> {
    let attempt = 0
    let resigned = 0
    for (; ;) {
        try {
            const ticket = await requestUploadTicket({ name: file.name, size: file.size, type: file.type })
            const uploaded = await uploadToTicket(ticket, file, { category })
            return { ticket, uploaded }
        } catch (err) {
            const status = statusOf(err)
            if (status === 401) throw new UploadError('登录已失效，请重新登录后再上传', 'AUTH_REQUIRED')
            if (status === 422) throw new UploadError((err as Error).message, 'UNSUPPORTED_TYPE')
            if (status === 413) throw new UploadError('文件超过服务端体积上限', 'TOO_LARGE')
            if (status === 410 && resigned < 1) {
                resigned += 1
                continue
            }
            if (!status || status >= 500) {
                attempt += 1
                if (attempt > 3) throw new UploadError(`上传失败：${(err as Error).message}`, 'UPLOAD_FAILED')
                await sleep(1000 * 2 ** (attempt - 1))
                continue
            }
            throw new UploadError(`上传失败：${(err as Error).message}`, 'UPLOAD_FAILED')
        }
    }
}

async function prepare(file: File): Promise<{ file: File; kind: 'image' | 'file' | 'audio'; width?: number; height?: number }> {
    const normalized = normalizeFile(file)
    const ext = extOf(normalized.name)
    if (!ALLOWED_EXT.includes(ext) || ext === 'gif') {
        throw new UploadError(`不支持 .${ext || '未知'}文件${ext === 'gif' ? '（GIF 请先转成 MP4 或 WebP）' : ''}`, 'UNSUPPORTED_TYPE')
    }

    if (AUDIO_EXT.includes(ext)) return { file: normalized, kind: 'audio' }
    if (!IMAGE_EXT.includes(ext)) return { file: normalized, kind: 'file' }

    const isImage = normalized.type.startsWith('image/') || IMAGE_EXT.includes(ext)
    if (!isImage) return { file: normalized, kind: 'file' }
    if (normalized.size <= COMPRESS_THRESHOLD) return { file: normalized, kind: 'image' }

    try {
        const compressed = await compressToBlob(normalized)
        const type = compressed.blob.type || 'image/webp'
        const suffix = type === 'image/png' ? 'png' : type === 'image/jpeg' ? 'jpg' : 'webp'
        const name = normalized.name.replace(/\.[^.]+$/, '') + `.${suffix}`
        return { file: new File([compressed.blob], name, { type }), kind: 'image', width: compressed.width, height: compressed.height }
    } catch (err) {
        throw new UploadError(`图片压缩失败：${(err as Error).message}`, 'COMPRESS_FAILED')
    }
}

async function processOne(file: File, category: string, makePublic: boolean, audioPublic = false): Promise<UploadedMedia> {
    const prepared = await prepare(file)
    const { uploaded } = await signAndUpload(prepared.file, category)
    // 图片跟随 makePublic；音频只在调用方明确要求时公开（附件类文件始终保持私密）
    const shouldPublic = (prepared.kind === 'image' && makePublic) || (prepared.kind === 'audio' && audioPublic)
    if (shouldPublic) {
        try {
            await setVisibility(uploaded.id, 'public')
        } catch {
            /* 可见性切换失败不阻断插入；前台可能不可见，由调用方提示 */
        }
    }
    return {
        id: uploaded.id,
        name: prepared.file.name,
        url: uploaded.url,
        size: uploaded.size || formatBytes(prepared.file.size),
        kind: prepared.kind,
    }
}

export function createUploadAdapter(options: { category?: string; makePublic?: boolean; audioPublic?: boolean } = {}): UploadAdapter {
    const category = options.category ?? '文章配图'
    const makePublic = options.makePublic !== false
    const audioPublic = options.audioPublic === true

    return {
        accept: FILE_ACCEPT,
        maxBytes: FALLBACK_MAX_BYTES,
        async upload(files, onProgress) {
            if (!serverConfig.enabled) throw new UploadError('未配置服务端，无法上传文件', 'NOT_CONFIGURED')

            const total = files.length
            const results: UploadedMedia[] = []
            let cursor = 0
            let aborted = false

            const worker = async () => {
                while (!aborted) {
                    const index = cursor
                    cursor += 1
                    if (index >= total) return
                    const file = files[index]
                    onProgress?.({ file, index, total, status: 'uploading' })
                    try {
                        const media = await processOne(file, category, makePublic, audioPublic)
                        results[index] = media
                        onProgress?.({ file, index, total, status: 'done' })
                    } catch (err) {
                        onProgress?.({ file, index, total, status: 'failed', message: (err as Error).message })
                        if (err instanceof UploadError && err.code === 'AUTH_REQUIRED') {
                            aborted = true
                            throw err
                        }
                    }
                }
            }

            await Promise.all(Array.from({ length: Math.min(CONCURRENCY, total) }, () => worker()))
            return results.filter((x): x is UploadedMedia => !!x)
        },
    }
}

/** 图片 Markdown 插入形态（design 2.5.2）。 */
export function imageMarkdown(media: UploadedMedia) {
    return `![${media.name}](${media.url})`
}

/** 附件容器插入形态；URL 独占一行，容器内容不做 Markdown 解析。 */
export function fileMarkdown(media: UploadedMedia) {
    return `:::file{name="${media.name}" size="${media.size}"}\n${media.url}\n:::`
}