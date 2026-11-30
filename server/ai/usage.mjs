/**
 * 用量、配额与缓存（fx.md A-06）。
 *
 * ai.json.usage 按天记账：{ day, model, tokens, cost, latency, source, ok }
 * 配额按 IP + 天；超限直接 429，前端自动落回预置问答。
 * 缓存键 = sha256(归一化问题 + 阅读上下文 + prompt 版本)，命中不消耗额度。
 */
import { createHash } from 'node:crypto'
import { env } from '../lib/env.mjs'
import { getStores } from '../lib/store.mjs'

export const today = () => new Date().toISOString().slice(0, 10)

function monthLedger(data, month) {
  data.ledger ??= {}
  if (!data.ledger[month]) {
    const rows = (data.usage ?? []).filter((u) => u.day.startsWith(month) && u.source === 'model')
    data.ledger[month] = { tokens: rows.reduce((n, u) => n + (u.tokens ?? 0), 0), cost: rows.reduce((n, u) => n + (u.cost ?? 0), 0), calls: rows.length }
  }
  return data.ledger[month]
}

/** Serialized reservations share the same ledger across every paid feature. */
export async function reservePaid(ip, feature, tokens) {
  const { ai } = await getStores()
  const limits = await effectiveLimits()
  const id = `${Date.now()}_${Math.random().toString(36).slice(2)}`
  const day = today(), month = day.slice(0, 7)
  await ai.update((data) => {
    data.reservations ??= {}
    // Expired calls remain conservatively charged after a process interruption.
    for (const [key, r] of Object.entries(data.reservations)) if (r.expires < Date.now()) {
      monthLedger(data, r.day.slice(0, 7)).tokens += r.tokens
      delete data.reservations[key]
    }
    const pending = Object.values(data.reservations)
    if (pending.length >= 4) throw Object.assign(new Error('AI 正忙，请稍后重试'), { status: 429, code: 'AI_BUSY' })
    if (monthLedger(data, month).tokens + pending.reduce((n, r) => n + r.tokens, 0) + tokens > limits.monthlyTokenBudget) throw Object.assign(new Error('AI 月预算不足'), { status: 429, code: 'MONTHLY_BUDGET_EXCEEDED' })
    data.quota ??= {}
    if ((data.quota[`${day}|${ip}`] ?? 0) >= Math.min(limits.dailyQuota, limits.perVisitorDailyLimit) || (data.quota[`${day}|__all__`] ?? 0) >= limits.dailyQuota) throw Object.assign(new Error('今日 AI 额度已用完'), { status: 429, code: 'QUOTA_EXCEEDED' })
    data.quota[`${day}|${ip}`] = (data.quota[`${day}|${ip}`] ?? 0) + 1
    data.quota[`${day}|__all__`] = (data.quota[`${day}|__all__`] ?? 0) + 1
    data.reservations[id] = { ip, feature, tokens, day, expires: Date.now() + 120000 }
  })
  return id
}

export async function settlePaid(id, { model, tokens, units = {}, ok = true, cost = null, estimated = true } = {}) {
  const { ai } = await getStores()
  await ai.update((data) => {
    const r = data.reservations?.[id]
    if (!r) return
    const charged = Math.max(0, tokens ?? r.tokens)
    const ledger = monthLedger(data, r.day.slice(0, 7))
    ledger.tokens += charged; ledger.cost += cost ?? 0; ledger.calls += 1
    data.usage.unshift({ id, day: r.day, ts: new Date().toISOString(), ip: r.ip, feature: r.feature, model, tokens: charged, cost, costStatus: cost === null ? 'unreconciled' : 'configured-estimate', priceVersion: process.env.AI_PRICE_VERSION || 'env-v1', units, ok, estimated, source: 'model', latency: 0 })
    data.usage = data.usage.slice(0, 5000)
    delete data.reservations[id]
  })
}

export const cacheKey = (message, context, promptVersion, extra = {}) =>
  createHash('sha256')
    .update(`${message.trim().toLowerCase()}|${JSON.stringify(context ?? null)}|v${promptVersion}|${JSON.stringify(extra)}`)
    .digest('hex')

/**
 * 后台「AI 配置 → 用量」保存的覆盖值在这里真正生效。
 * 之前 checkQuota / checkBudget 只读 .env，后台改了额度却不影响真实请求。
 * 语义：dailyQuota = 全站每日总次数；perVisitorDailyLimit = 单访客每日上限；
 * 实际单访客上限取两者较小值，保证任一旋钮收紧都立刻生效。
 */
async function effectiveLimits() {
  const { ai } = await getStores()
  const data = await ai.read()
  const s = data.settings ?? {}
  const positive = (v, fallback) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : fallback)
  const dailyQuota = positive(s.dailyQuota, env.ai.dailyQuota)
  return {
    dailyQuota,
    monthlyTokenBudget: positive(s.monthlyTokenBudget, env.ai.monthlyTokenBudget),
    perVisitorDailyLimit: positive(s.perVisitorDailyLimit, dailyQuota),
    source: Object.keys(s).length ? 'admin' : 'env',
  }
}

export async function checkQuota(ip) {
  const { ai } = await getStores()
  const data = await ai.read()
  const day = today()
  const limits = await effectiveLimits()
  // BE-07：配额计数独立于 usage 的截断数组，避免 5000 条上限把当天计数“挤出”
  const used = data.quota?.[`${day}|${ip}`] ?? 0
  const globalUsed = data.quota?.[`${day}|__all__`] ?? 0
  const limit = Math.min(limits.dailyQuota, limits.perVisitorDailyLimit)
  const ipOk = used < limit
  const globalOk = globalUsed < limits.dailyQuota
  return {
    ok: ipOk && globalOk,
    used,
    limit,
    globalUsed,
    globalLimit: limits.dailyQuota,
    reason: !ipOk ? 'visitor' : !globalOk ? 'global' : null,
    source: limits.source,
  }
}

/** AI-05：月度 token 预算只统计真实模型消耗，不把检索 / 降级估算算进去。 */
export async function checkBudget() {
  const { ai } = await getStores()
  const data = await ai.read()
  const limits = await effectiveLimits()
  const month = today().slice(0, 7)
  const used = monthLedger(structuredClone(data), month).tokens
  return { ok: used < limits.monthlyTokenBudget, used, limit: limits.monthlyTokenBudget, source: limits.source }
}

/** 原子预留配额：检查与自增在同一把存储写锁内完成，避免并发超额。 */
export async function reserveQuota(ip) {
  const { ai } = await getStores()
  const limits = await effectiveLimits()
  const day = today()
  let outcome = null
  await ai.update((data) => {
    data.quota = data.quota ?? {}
    const used = data.quota[`${day}|${ip}`] ?? 0
    const globalUsed = data.quota[`${day}|__all__`] ?? 0
    const limit = Math.min(limits.dailyQuota, limits.perVisitorDailyLimit)
    if (used >= limit) {
      outcome = { ok: false, used, limit, globalUsed, globalLimit: limits.dailyQuota, reason: 'visitor', source: limits.source }
      return
    }
    if (globalUsed >= limits.dailyQuota) {
      outcome = { ok: false, used, limit, globalUsed, globalLimit: limits.dailyQuota, reason: 'global', source: limits.source }
      return
    }
    data.quota[`${day}|${ip}`] = used + 1
    data.quota[`${day}|__all__`] = globalUsed + 1
    outcome = { ok: true, used: used + 1, limit, globalUsed: globalUsed + 1, globalLimit: limits.dailyQuota, reason: null, source: limits.source }
  })
  return outcome
}

export async function consumeQuota(ip) {
  const { ai } = await getStores()
  const day = today()
  await ai.update((data) => {
    data.quota = data.quota ?? {}
    data.quota[`${day}|${ip}`] = (data.quota[`${day}|${ip}`] ?? 0) + 1
    data.quota[`${day}|__all__`] = (data.quota[`${day}|__all__`] ?? 0) + 1
  })
}

export async function recordUsage({ ip, model, tokens, cost, latency, source, ok, feature = 'chat', estimated = false, units = {} }) {
  const { ai } = await getStores()
  await ai.update((data) => {
    const ledger = monthLedger(data, today().slice(0, 7))
    if (source === 'model') { ledger.tokens += tokens ?? 0; ledger.cost += cost ?? 0; ledger.calls += 1 }
    data.usage.unshift({
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      day: today(),
      ip,
      model,
      tokens,
      cost,
      latency,
      source,
      ok,
      feature, estimated, units,
      ts: new Date().toISOString(),
    })
    data.usage = data.usage.slice(0, 5000)
  })
}

export async function getUsageSummary() {
  const { ai } = await getStores()
  const data = await ai.read()
  const limits = await effectiveLimits()
  const day = today()
  const month = day.slice(0, 7)
  const monthRows = data.usage.filter((u) => u.day.startsWith(month))
  const tokens = monthRows.reduce((s, u) => s + (u.tokens ?? 0), 0)
  const cost = monthRows.reduce((s, u) => s + (u.cost ?? 0), 0)
  const ok = monthRows.filter((u) => u.ok).length
  const latency = monthRows.length ? Math.round(monthRows.reduce((s, u) => s + (u.latency ?? 0), 0) / monthRows.length) : 0

  const byDay = new Map()
  for (const u of monthRows) {
    const cur = byDay.get(u.day) ?? { tokens: 0, cost: 0, calls: 0 }
    cur.tokens += u.tokens ?? 0
    cur.cost += u.cost ?? 0
    cur.calls += 1
    byDay.set(u.day, cur)
  }

  const byModelMap = new Map()
  for (const u of monthRows) byModelMap.set(u.model, (byModelMap.get(u.model) ?? 0) + (u.tokens ?? 0))
  const total = [...byModelMap.values()].reduce((s, v) => s + v, 0) || 1
  const budget = limits.monthlyTokenBudget
  const monthTokensUsed = monthLedger(structuredClone(data), month).tokens
  const usageRatio = budget ? Number(((monthTokensUsed / budget) * 100).toFixed(1)) : 0
  const quotaWarning = usageRatio >= 100 ? 'blocked' : usageRatio >= 80 ? 'warning' : 'ok'

  return {
    day,
    month,
    monthTokens: monthLedger(structuredClone(data), month).tokens,
    monthCost: Number(monthLedger(structuredClone(data), month).cost.toFixed(3)),
    costStatus: 'configured-estimate; multimodal costs require supplier reconciliation',
    unreconciledCalls: monthRows.filter((r) => r.cost == null).length,
    avgLatency: latency,
    successRate: monthRows.length ? Number(((ok / monthRows.length) * 100).toFixed(1)) : 100,
    budget: limits.monthlyTokenBudget,
    usageRatio,
    quotaWarning,
    dailyQuota: limits.dailyQuota,
    perVisitorDailyLimit: limits.perVisitorDailyLimit,
    limitsSource: limits.source,
    daily: [...byDay.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .slice(-14)
      .map(([date, v]) => ({ date, ...v, cost: Number(v.cost.toFixed(2)) })),
    byModel: [...byModelMap.entries()].map(([label, value]) => ({ label, value: Math.round((value / total) * 100) })),
    recent: data.usage.slice(0, 20),
  }
}

export function priceOf(tokens) {
  return Number(((tokens / 1000) * env.ai.pricePer1k).toFixed(4))
}

/** AI-06：输入 + 输出分开计费，不再只算 completion */
export function costOf(promptTokens, completionTokens, model) {
  let rates = {}
  try { rates = JSON.parse(process.env.AI_MODEL_PRICES || '{}') } catch { throw new Error('AI_MODEL_PRICES 必须是 JSON 对象') }
  const rate = rates[model]
  if (model && model !== env.ai.model && !rate) return null
  const inputRate = rate?.inputPer1k ?? env.ai.priceInputPer1k
  const outputRate = rate?.outputPer1k ?? env.ai.priceOutputPer1k
  if (![inputRate, outputRate].every((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0)) throw new Error('模型单价必须是非负有限数值')
  const input = (promptTokens / 1000) * inputRate
  const output = (completionTokens / 1000) * outputRate
  return Number((input + output).toFixed(4))
}
