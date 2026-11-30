/**
 * 内容写入守卫（design.md 1.1.3-(1) / 2.1.3-(1)）。
 *
 * 把「版本 → 结构 → 链接 → 状态机」四段校验收敛到单一入口：
 *   · guardVersion：强制乐观锁（缺失 428 / 不匹配 409）
 *   · guardContent：对合并后的完整记录做结构与链接白名单校验（validateContent 内部已含 safeLinks）
 *   · collectIssues：dryRun 预检，只收集问题不落库
 *
 * 约束：调用方必须传入「合并后的完整记录」，否则更新部分字段会误报缺失（见 design.md 1.2.2）。
 */
import { validateContent, requireVersion } from './content-schema.mjs'

/** 结构与链接校验；publishing=true 时执行发布必填校验。返回原记录以便链式使用。 */
export function guardContent(domain, item, publishing = item?.status === 'published') {
    validateContent(domain, item, publishing)
    return item
}

/** 强制乐观锁：缺失版本 → 428 VERSION_REQUIRED；版本不匹配 → 409 VERSION_CONFLICT。 */
export function guardVersion(req, item) {
    requireVersion(req, item)
}

/** dryRun 预检：把首个校验错误翻译成 { field, message }，未命中返回空数组。 */
export function collectIssues(domain, item, publishing = true) {
    try {
        validateContent(domain, item, publishing)
        return []
    } catch (err) {
        return [{ field: err?.details?.field ?? 'payload', message: err?.message ?? '校验失败' }]
    }
}