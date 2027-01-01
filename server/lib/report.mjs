/**
 * 规则周报的唯一生成点（后台总览 + 邮件发送共用）。
 * 不调用模型：数字全部来自真实埋点与内容库，避免把示例值当真实指标。
 */
import { getStores } from './store.mjs'
import { env } from './env.mjs'

export async function buildWeeklyReport() {
  const stores = await getStores()
  const [analytics, guestbook, content, ai] = await Promise.all([
    stores.analytics.read(),
    stores.guestbook.read(),
    stores.content.read(),
    stores.ai.read(),
  ])
  const weekAgo = Date.now() - 7 * 86400000
  const hits = analytics.hits.filter((h) => new Date(h.ts).getTime() >= weekAgo)
  const pv = hits.length
  const uv = new Set(hits.map((h) => h.sessionHash ?? h.ipHash)).size
  const aiRounds = hits.filter((h) => h.kind === 'ai').length
  const pending = guestbook.messages.filter((m) => m.status === 'pending').length
  const drafts = ['articles', 'projects', 'moments'].reduce(
    (s, d) => s + (content[d] ?? []).filter((x) => x.status !== 'published').length,
    0,
  )
  const tokens = ai.usage.filter((u) => new Date(u.ts).getTime() >= weekAgo).reduce((s, u) => s + (u.tokens ?? 0), 0)
  const text = [
    `近 7 天：PV ${pv} / UV ${uv} / AI 轮次 ${aiRounds}。`,
    `内容：待审 ${pending} 条留言、非公开内容 ${drafts} 条。`,
    `AI：本周 token 估算 ${tokens}，日配额 ${env.ai.dailyQuota}。`,
    pending > 0 ? '建议一：先清掉互动审核里的待审留言。' : '建议一：互动队列为空，可以按计划补一篇长文。',
    drafts > 0 ? '建议二：把草稿里最近改过的一篇补完并发布，索引会自动重建。' : '建议二：内容都在已发布状态，适合做一次旧文回顾。',
    aiRounds === 0 ? '建议三：近 7 天没有 AI 会话，检查 VITE_API_BASE 或助手入口。' : '建议三：用 AI 用量页确认缓存命中与降级比例。',
  ].join('\n')
  return {
    generatedAt: new Date().toISOString(),
    source: 'rules',
    note: '规则生成（未调用模型）',
    kpis: { pv, uv, ai: aiRounds, pending, drafts, tokens },
    text,
  }
}