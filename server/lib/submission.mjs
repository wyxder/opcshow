/**
 * 统一投稿模型与批量审核（design.md 1.1.3-(3) / 2.1.3-(2)）。
 *
 * 留言 / 弹幕 / 友链共享 kind / status / reasons 语义：
 *   · guestbook → guestbook.json messages
 *   · danmaku   → content.json danmaku（存量历史 + 新投稿）
 *   · friend    → content.json friends（友链申请）
 *
 * 批量审核采用「逐条校验 + 部分失败汇总」，单次 ≤ 100，整体快速完成。
 */
import { getStores } from './store.mjs'

export const SUBMISSION_KINDS = ['guestbook', 'danmaku', 'friend']

const pendingOf = (list) => (list ?? []).filter((x) => x.status === 'pending').length

/** 聚合待审计数：{ total, byKind: { guestbook, danmaku, friend } }。 */
export async function pendingCounts() {
    const stores = await getStores()
    const [gb, content] = await Promise.all([stores.guestbook.read(), stores.content.read()])
    const byKind = {
        guestbook: pendingOf(gb.messages),
        danmaku: pendingOf(content.danmaku),
        friend: pendingOf(content.friends),
    }
    return { total: byKind.guestbook + byKind.danmaku + byKind.friend, byKind }
}

function applyAction(item, kind, action, actor) {
    if (kind === 'friend') {
        item.status = action === 'approve' ? 'published' : 'hidden'
    } else if (kind === 'danmaku') {
        item.status = action === 'approve' ? 'published' : 'hidden'
    } else {
        item.status = action === 'approve' ? 'published' : action === 'reject' ? 'rejected' : 'deleted'
    }
    item.reviewedBy = actor ?? null
    item.reviewedAt = new Date().toISOString()
}

/** 统一批量审核：返回 { changed, failed: { id, reason }[] }。 */
export async function batchReview({ kind, ids, action, actor }) {
    if (!SUBMISSION_KINDS.includes(kind)) throw Object.assign(new Error('不支持的投稿类型'), { status: 422, code: 'INVALID_KIND' })
    if (!['approve', 'reject', 'delete'].includes(action)) throw Object.assign(new Error('审核动作不合法'), { status: 422, code: 'INVALID_ACTION' })
    const idSet = new Set((ids ?? []).map(String).slice(0, 100))
    if (!idSet.size) throw Object.assign(new Error('请选择要操作的对象'), { status: 422, code: 'EMPTY_IDS' })

    const stores = await getStores()
    let changed = 0
    const failed = []

    if (kind === 'guestbook') {
        await stores.guestbook.update((d) => {
            for (const id of idSet) {
                const m = (d.messages ?? []).find((x) => String(x.id) === id)
                if (!m) {
                    failed.push({ id, reason: '不存在' })
                    continue
                }
                applyAction(m, kind, action, actor)
                changed += 1
            }
        })
    } else {
        const domain = kind === 'danmaku' ? 'danmaku' : 'friends'
        await stores.content.update((d) => {
            const list = d[domain] ?? (d[domain] = [])
            for (const id of idSet) {
                const m = list.find((x) => String(x.id) === id)
                if (!m) {
                    failed.push({ id, reason: '不存在' })
                    continue
                }
                applyAction(m, kind, action, actor)
                m.version = (Number(m.version) || 1) + 1
                changed += 1
            }
        })
    }
    return { changed, failed }
}