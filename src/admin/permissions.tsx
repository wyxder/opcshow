import { createContext, useContext, type ReactNode } from 'react'
import type { Permission } from '@/services/auth'

/**
 * 权限上下文（design.md 2.1.3-(7) / 任务 1.4）。
 *
 * AdminApp 用会话下发的 permissions 提供上下文，页面内按钮统一经 can(permission) 判定，
 * 无权限时禁用并给出原因，而不是点击后才 403。
 * permissions 为 null（demo 会话）时视作全部放行（写操作仍受演示模式禁用约束）。
 */
const PermissionsContext = createContext<readonly Permission[] | null>(null)

export function PermissionsProvider({ permissions, children }: { permissions: readonly Permission[] | null; children: ReactNode }) {
    return <PermissionsContext.Provider value={permissions}>{children}</PermissionsContext.Provider>
}

export function usePermissions() {
    const permissions = useContext(PermissionsContext)
    const can = (permission: Permission) => !permissions || permissions.includes(permission)
    return { permissions, can }
}