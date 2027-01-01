/**
 * 投稿审核规则的唯一生效点（后台「互动审核 → 审核规则」）。
 *
 * 之前 settings.reviewRules 只是被存下来，投稿端完全没读，导致后台配置形同虚设。
 * 这里把「内置敏感词 + 后台自定义黑名单 + 长度 + 需登录 + 自动通过」收敛成一个判定，
 * 留言 / 弹幕共用，保证后台改了规则立刻对真实投稿生效。
 */
import { getStores } from './store.mjs'
import { containsBlocked } from './validate.mjs'
import { getIntegrations } from './integrations.mjs'
import { activePrompt } from '../ai/prompts.mjs'
import { modelAvailable, streamModel } from '../ai/gateway.mjs'
import { estimateTokens } from '../ai/rag.mjs'
import { reservePaid, settlePaid } from '../ai/usage.mjs'
import { env } from './env.mjs'

export const DEFAULT_REVIEW_RULES = {
  autoApprove: false,
  keywordBlacklist: ['广告', '博彩', '代开发票'],
  maxLength: 200,
  requireLogin: false,
}

export async function getReviewRules() {
  const data = await (await getStores()).settings.read()
  return { ...DEFAULT_REVIEW_RULES, ...(data.reviewRules ?? {}) }
}

/**
 * @param {string} value 投稿正文
 * @param {{ authenticated?: boolean }} opts 访客是否已登录（requireLogin 用）
 * @returns {{ status, flagged, autoApproved, reject, reasons, matched, maxLength }}
 */
export async function evaluateSubmission(value, { authenticated = false, ip = '' } = {}) {
  const rules = await getReviewRules()
  const lower = String(value).toLowerCase()
  const custom = (Array.isArray(rules.keywordBlacklist) ? rules.keywordBlacklist : [])
    .map((w) => String(w).trim())
    .filter((w) => w && lower.includes(w.toLowerCase()))
  const builtinHit = containsBlocked(value)
  const flagged = builtinHit || custom.length > 0
  const reasons = []
  if (builtinHit) reasons.push('命中内置敏感词')
  if (custom.length) reasons.push(`命中黑名单关键词：${[...new Set(custom)].join('、')}`)
  if (flagged) reasons.push('转人工审核')

  const maxLength = Number(rules.maxLength) || DEFAULT_REVIEW_RULES.maxLength
  const tooLong = value.length > maxLength
  if (tooLong) reasons.push(`超过最大长度 ${maxLength} 字`)

  const needLogin = Boolean(rules.requireLogin) && !authenticated
  if (needLogin) reasons.push('当前规则要求登录后投稿')

  // 超限直接拒绝；命中黑名单一律不自动通过，即使开了自动审核
  const reject = tooLong || needLogin
  let autoApproved = !reject && !flagged && Boolean(rules.autoApprove)

  // AI 辅助分类：默认在「系统设置 → 集成」关闭；开启后仅在模型可用时调用，
  // 任何失败都不影响规则判定，只在返回值里如实标注 aiReview。
  let aiReview = null
  const integrations = await getIntegrations()
  if (!reject && integrations.ai.moderation && modelAvailable()) {
    let reservation = null
    try {
      const { ai } = await getStores()
      const aiData = await ai.read()
      const prompt = activePrompt(aiData.prompts, '互动审核')
      const customModel = (aiData.models ?? []).find((m) => m.isDefault && m.enabled && m.source !== 'env')
      const model = customModel?.model || env.ai.model
      const messages = [
        {
          role: 'system',
          content: `${prompt.body}\n只输出 JSON，格式：{"category":"咨询|合作|闲聊|垃圾信息","confidence":0到1,"spam":true或false}`,
        },
        { role: 'user', content: String(value).slice(0, 500) },
      ]
      const promptText = messages.map((m) => m.content).join(' ')
      reservation = await reservePaid(ip || 'system:moderation', 'moderation', estimateTokens(promptText) + 120)
      const run = await streamModel(messages, { model })
      const matched = /\{[\s\S]*\}/.exec(run.text)
      const parsed = matched ? JSON.parse(matched[0]) : null
      const confidence = Math.min(1, Math.max(0, Number(parsed?.confidence) || 0))
      aiReview = {
        category: String(parsed?.category ?? '未知').slice(0, 20),
        confidence,
        spam: parsed?.spam === true || parsed?.category === '垃圾信息',
        model,
      }
      if (aiReview.spam && confidence >= 0.6) {
        flagged = true
        autoApproved = false
        reasons.push(`AI 判定疑似垃圾信息（${Math.round(confidence * 100)}%）`)
      }
      await settlePaid(reservation, {
        model,
        tokens: run.usage.promptTokens + run.usage.completionTokens,
        cost: null,
        units: { feature: 'moderation' },
        ok: true,
        estimated: true,
      })
      reservation = null
    } catch (err) {
      aiReview = { category: null, confidence: 0, spam: false, error: err?.message ?? 'AI 审核失败' }
      if (reservation) await settlePaid(reservation, { ok: false, estimated: true }).catch(() => {})
    }
  }

  return {
    status: autoApproved ? 'published' : 'pending',
    flagged,
    autoApproved,
    reject,
    reasons,
    matched: [...new Set(custom)],
    maxLength,
    aiReview,
  }
}
