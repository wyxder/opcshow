/**
 * 后台鉴权（fx.md B2 / design.md 2.2.1）。
 *
 * 安全基线：后台始终要求登录，不存在「未登录也能进 /admin」的旁路。
 * 这里的做法是：
 *   · 无论是否配置服务端，getSession() 拿不到真实会话一律返回 null，由 AdminApp 拦到登录页；
 *   · 配置了服务端 → 走 /api/auth/session（HttpOnly Cookie），拿不到会话就跳登录；
 *     会话返回 permissions[]，前端据此过滤菜单与按钮闸门（can()）。
 *
 * 角色：owner > admin > editor，权限点由服务端 permissionsOf(role) 下发。
 */
import { serverConfig } from './config'
import { apiJson, apiJsonSafe } from './http'

export type AdminRole = 'owner' | 'admin' | 'editor' | 'demo'

/** 与服务端 server/lib/rbac.mjs 的 PERMISSIONS 保持同构。 */
export type Permission =
  | 'content.read'
  | 'content.write'
  | 'content.publish'
  | 'content.delete'
  | 'review.read'
  | 'review.write'
  | 'resume.read'
  | 'resume.parse'
  | 'resume.modules'
  | 'resume.version.delete'
  | 'resume.publish'
  | 'files.read'
  | 'files.upload'
  | 'files.share'
  | 'files.purge'
  | 'files.trash.empty'
  | 'ai.prompt.write'
  | 'ai.model.write'
  | 'ai.key.write'
  | 'ai.usage.reset'
  | 'ai.cache.clear'
  | 'profile.write'
  | 'account.read'
  | 'account.write'
  | 'token.write'
  | 'session.revoke'
  | 'security.ipguard.write'
  | 'security.loginlog.read'
  | 'settings.write'
  | 'backup.create'
  | 'backup.delete'
  | 'backup.restore'
  | 'config.import'
  | 'diagnostics.read'
  | 'audit.read'
  | 'owner.transfer'

export type AdminSession = {
  mode: 'demo' | 'real'
  user: string
  role: AdminRole
  /** 真实会话由服务端下发的权限点；demo 会话没有，视为全部放行（但写操作仍被演示模式禁用）。 */
  permissions?: Permission[]
  /** 真实会话的过期时间，demo 会话没有 */
  expiresAt?: string
}

export const DEMO_SESSION: AdminSession = { mode: 'demo', user: '演示访客', role: 'demo' }

export async function getSession(): Promise<AdminSession | null> {
  // 未配置服务端也绝不放行：没有真实会话就返回 null，由 AdminApp 拦到登录页。
  // （历史上这里会返回 DEMO_SESSION，导致点进 /admin 即免密进入 —— 已移除。）
  if (!serverConfig.enabled) return null
  return apiJsonSafe<AdminSession>('/api/auth/session')
}

export async function login(input: { user: string; password: string; totp?: string }): Promise<AdminSession> {
  // 始终走后端鉴权；未配置时也按同源 /api 尝试，绝不本地伪造会话。
  return apiJson<AdminSession>(serverConfig.authLoginPath, { method: 'POST', body: JSON.stringify(input) })
}

export async function logout() {
  if (!serverConfig.enabled) return
  await apiJson('/api/auth/logout', { method: 'POST' })
  navigator.serviceWorker?.controller?.postMessage('CLEAR_PRIVATE_CACHE')
}

export type OauthAvailability = { github: { enabled: boolean } }

/** 登录页用：公开接口，只返回 GitHub 登录是否启用。 */
export async function getOauthAvailability(): Promise<OauthAvailability> {
  if (!serverConfig.enabled) return { github: { enabled: false } }
  return (await apiJsonSafe<OauthAvailability>('/api/oauth/status')) ?? { github: { enabled: false } }
}

export async function startGithubLogin(): Promise<{ url: string }> {
  return apiJson<{ url: string }>('/api/admin/oauth/github/start?mode=login')
}

/** 写操作前的统一检查：真实模式下 role 必须是 owner/admin/editor */
export function canWrite(session: AdminSession | null) {
  if (session?.mode === 'demo') return true // 演示模式不拦，但界面会标注未鉴权
  return session?.role === 'owner' || session?.role === 'admin' || session?.role === 'editor'
}

/** 权限点闸门：演示模式放行（写操作仍由演示模式禁用），真实模式以服务端下发的 permissions 为准。 */
export function can(session: AdminSession | null, permission: Permission) {
  if (session?.mode === 'demo') return true
  return session?.permissions?.includes(permission) ?? false
}
