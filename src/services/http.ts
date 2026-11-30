import { apiUrl, serverConfig } from './config'

export type ApiErrorInit = {
  code?: string
  details?: Record<string, unknown>
  body?: unknown
}

/** 统一的接口错误：UI 只需要区分「网络/服务不可用」和「业务失败」两类。 */
export class ApiError extends Error {
  readonly code?: string
  readonly details?: Record<string, unknown>
  readonly body?: unknown

  constructor(
    message: string,
    readonly status?: number,
    init?: ApiErrorInit,
  ) {
    super(message)
    this.name = 'ApiError'
    this.code = init?.code
    this.details = init?.details
    this.body = init?.body
  }
}

/** 乐观锁冲突的唯一判定入口：不要在各处硬写 'VERSION_CONFLICT'。 */
export function isVersionConflict(err: unknown): boolean {
  return err instanceof ApiError && err.status === 409 && err.code === 'VERSION_CONFLICT'
}

/** 未接服务端时抛这个，调用方据此回落本地实现，UI 标注「预置 / 本机」。 */
export class NotSupportedError extends Error {
  constructor(feature: string) {
    super(`${feature} 需要服务端能力，当前为纯前端演示模式`)
    this.name = 'NotSupportedError'
  }
}

export function isNotSupported(err: unknown): err is NotSupportedError {
  return err instanceof NotSupportedError
}

type FetchInit = RequestInit & { timeoutMs?: number }

/**
 * 带超时的 JSON 请求。没有配置 baseUrl 时直接抛 NotSupportedError，
 * 保证「未接后端」是一个可预判的分支，而不是一个 fetch 失败。
 */
export async function apiJson<T>(path: string, init: FetchInit = {}): Promise<T> {
  if (!serverConfig.enabled) throw new NotSupportedError(path)
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), init.timeoutMs ?? serverConfig.requestTimeoutMs)
  try {
    const res = await fetch(apiUrl(path), {
      ...init,
      signal: controller.signal,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    })
    if (!res.ok) {
      let body: unknown = undefined
      try {
        body = await res.json()
      } catch {
        /* HTML 错误页 / 空体：保留状态码，不吞错误类型 */
      }
      const parsed = (body && typeof body === 'object' ? body : {}) as { code?: unknown; details?: unknown; message?: unknown }
      const code = typeof parsed.code === 'string' ? parsed.code : undefined
      const details = parsed.details && typeof parsed.details === 'object' ? (parsed.details as Record<string, unknown>) : undefined
      const message = typeof parsed.message === 'string' ? parsed.message : `${path} → HTTP ${res.status}`
      throw new ApiError(message, res.status, { code, details, body })
    }
    return (await res.json()) as T
  } catch (err) {
    if (err instanceof ApiError) throw err
    if ((err as Error)?.name === 'AbortError') throw new ApiError(`${path} 请求超时`)
    throw new ApiError(`${path} 网络不可用：${(err as Error)?.message ?? 'unknown'}`)
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * 错误码 → 中文提示映射（design.md 2.2.1 错误码表）。
 * 统一解析服务端 { code, message, details }，把技术错误码翻译成人话。
 */
const ERROR_HINTS: Record<string, string> = {
  UNAUTHORIZED: '登录已失效，请重新登录',
  FORBIDDEN: '当前角色无权执行该操作',
  VERSION_REQUIRED: '请重新载入最新内容后再保存',
  VERSION_CONFLICT: '内容已被他人修改，请重新载入',
  INVALID_CONTENT: '内容结构校验未通过',
  INVALID_LINK: '存在不合法的链接地址',
  INVALID_TRANSITION: '当前状态不允许该操作',
  REVIEW_REJECTED: '投稿未通过审核规则',
  UNSUPPORTED_FORMAT: '不支持的文件格式',
  PARSE_INCOMPLETE: '解析尚未完成，请稍候或重试',
  JOB_NOT_RETRYABLE: '当前任务状态不允许该操作',
  LAST_ADMIN: '至少保留一个启用的管理员',
  SELF_LOCKOUT: '不能停用或降级当前登录账号',
  LAST_DEFAULT_MODEL: '请先启用一个可用的备用模型',
  PROMPT_VERSION_MISSING: '目标历史版本不存在',
  MODEL_AUTH_FAILED: '模型密钥校验失败',
  BACKUP_KEY_REQUIRED: '缺少备份加密密钥配置',
  CURRENT_VERSION_PROTECTED: '当前生效版本不可删除',
  NO_ENABLED_MODULE: '至少需要启用一个简历模块',
  MODEL_SECRET_REQUIRED: '缺少模型密钥加密配置',
  INVALID_ACTION: '审核动作不合法',
  EMPTY_IDS: '请先选择要操作的对象',
}

/** 把任意错误翻译成可展示的中文提示；优先使用错误码对应的引导语。 */
export function apiErrorMessage(err: unknown, fallback = '操作失败'): string {
  if (err instanceof ApiError) {
    const hint = err.code ? ERROR_HINTS[err.code] : undefined
    return hint ?? (err.message || fallback)
  }
  const msg = (err as Error)?.message
  return msg || fallback
}

/** B2：刷新页面时不因为「拿不到会话」把站点打死，所以失败一律返回 null */
export async function apiJsonSafe<T>(path: string, init: FetchInit = {}): Promise<T | null> {
  try {
    return await apiJson<T>(path, init)
  } catch {
    return null
  }
}
