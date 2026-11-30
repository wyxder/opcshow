/**
 * RBAC 权限矩阵（design.md 2.2.1）。
 *
 * 权限点集中定义，路由层与前端共用同一套语义，避免「菜单可见但接口 403」。
 * owner > admin > editor：owner 是 admin 的超集，admin 是 editor 的超集。
 */

export const PERMISSIONS = [
    'content.read',
    'content.write',
    'content.publish',
    'content.delete',
    'review.read',
    'review.write',
    'resume.read',
    'resume.parse',
    'resume.modules',
    'resume.version.delete',
    'resume.publish',
    'files.read',
    'files.upload',
    'files.share',
    'files.purge',
    'files.trash.empty',
    'ai.prompt.write',
    'ai.model.write',
    'ai.key.write',
    'ai.usage.reset',
    'ai.cache.clear',
    'profile.write',
    'account.read',
    'account.write',
    'token.write',
    'session.revoke',
    'security.ipguard.write',
    'security.loginlog.read',
    'settings.write',
    'backup.create',
    'backup.delete',
    'backup.restore',
    'config.import',
    'diagnostics.read',
    'audit.read',
    'owner.transfer',
]

const EDITOR = [
    'content.read',
    'content.write',
    'content.publish',
    'content.delete',
    'review.read',
    'review.write',
    'resume.read',
    'resume.parse',
    'resume.modules',
    'files.read',
    'files.upload',
    'files.share',
    'ai.prompt.write',
]

const ADMIN = [
    ...EDITOR,
    'resume.version.delete',
    'resume.publish',
    'files.purge',
    'files.trash.empty',
    'ai.model.write',
    'ai.key.write',
    'ai.usage.reset',
    'ai.cache.clear',
    'profile.write',
    'account.read',
    'account.write',
    'token.write',
    'session.revoke',
    'security.ipguard.write',
    'security.loginlog.read',
    'settings.write',
    'backup.create',
    'backup.delete',
    'diagnostics.read',
    'audit.read',
]

const OWNER = [...ADMIN, 'backup.restore', 'config.import', 'owner.transfer']

export const ROLE_MATRIX = Object.freeze({
    owner: Object.freeze(OWNER),
    admin: Object.freeze(ADMIN),
    editor: Object.freeze(EDITOR),
})

export const ROLES = Object.keys(ROLE_MATRIX)

export function isRole(role) {
    return typeof role === 'string' && Object.prototype.hasOwnProperty.call(ROLE_MATRIX, role)
}

export function permissionsOf(role) {
    const list = ROLE_MATRIX[role]
    return list ? [...list] : []
}

export function can(role, permission) {
    const list = ROLE_MATRIX[role]
    return Array.isArray(list) && list.includes(permission)
}