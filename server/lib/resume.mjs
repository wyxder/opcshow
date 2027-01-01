/**
 * 简历模块与版本的持久化（后台「简历管理」三个 Tab 的真源）。
 *
 * 解析任务完成后会把识别出的字段写成一个版本；模块编辑与版本恢复都落 resume.json。
 */
import { getStores } from './store.mjs'
import { getIntegrations } from './integrations.mjs'
import { activePrompt } from '../ai/prompts.mjs'
import { modelAvailable, streamModel } from '../ai/gateway.mjs'
import { estimateTokens } from '../ai/rag.mjs'
import { costOf, reservePaid, settlePaid } from '../ai/usage.mjs'
import { env } from './env.mjs'

const newId = () => `rv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`

function modelOf(aiData) {
  const custom = (aiData.models ?? []).find((m) => m.isDefault && m.enabled && m.source !== 'env')
  return custom?.model || env.ai.model
}

export async function getResumeState() {
  const { resume } = await getStores()
  return resume.read()
}

export async function saveModules(modules, actor) {
  const { resume } = await getStores()
  return resume.update((data) => {
    data.modules = (modules ?? []).map((m, i) => ({
      id: m.id ?? `m_${i + 1}`,
      title: String(m.title ?? `模块 ${i + 1}`),
      summary: String(m.summary ?? ''),
      items: Array.isArray(m.items) ? m.items.map(String) : [],
      enabled: m.enabled !== false,
      updatedAt: new Date().toISOString(),
    }))
    data.updatedBy = actor ?? null
    return data.modules
  })
}

export async function createVersion({ name, note, modules, source = 'manual', actor, jobId }) {
  const { resume } = await getStores()
  return resume.update((data) => {
    if (jobId && data.versions.some((v) => v.jobId === jobId)) return data.versions.find((v) => v.jobId === jobId)
    const version = {
      jobId,
      id: newId(),
      name: String(name || `版本 ${data.versions.length + 1}`),
      note: String(note ?? ''),
      source,
      actor: actor ?? null,
      createdAt: new Date().toISOString(),
      modules: structuredClone(modules ?? data.modules ?? []),
    }
    data.versions.unshift(version)
    data.versions = data.versions.slice(0, 50)
    return version
  })
}

export async function restoreVersion(id, actor) {
  const { resume } = await getStores()
  return resume.update((data) => {
    const version = data.versions.find((v) => v.id === id)
    if (!version) throw Object.assign(new Error('版本不存在'), { status: 404, code: 'NOT_FOUND' })
    data.modules = structuredClone(version.modules)
    data.updatedBy = actor ?? null
    return { modules: data.modules, restoredFrom: version.id }
  })
}

export async function deleteVersion(id) {
  const { resume } = await getStores()
  return resume.update((data) => {
    // 需求 5.3.6：当前公开版本不可删除
    if (data.publicVersion?.id === id) {
      throw Object.assign(new Error('当前生效版本不可删除，请先发布其它版本'), { status: 422, code: 'CURRENT_VERSION_PROTECTED' })
    }
    const before = data.versions.length
    data.versions = data.versions.filter((v) => v.id !== id)
    if (data.versions.length === before) throw Object.assign(new Error('版本不存在'), { status: 404, code: 'NOT_FOUND' })
    return { ok: true }
  })
}

/**
 * 按版本生成摘要（需求 5.3.7）：只引用模块已存在的字段，不编造原文外实体。
 * 优先使用后台「提示词 → 简历解析」接入模型；模型不可用或失败时降级规则模板，
 * 并在 generator / reason 字段如实标注，绝不把规则结果伪装成模型生成。
 */
export async function generateSummary(versionId) {
  const { resume, ai } = await getStores()
  const data = await resume.read()
  const version = data.versions.find((v) => v.id === versionId)
  if (!version) throw Object.assign(new Error('版本不存在'), { status: 404, code: 'NOT_FOUND' })
  const modules = (version.modules ?? []).filter((m) => m.enabled !== false)
  const basis = []
  const parts = []
  for (const m of modules) {
    const value = String(m.summary ?? '').trim()
    if (!value) continue
    basis.push(m.title)
    parts.push(`${m.title}：${value}`)
  }
  const ruleSummary = parts.length
    ? `本简历版本「${version.name}」共 ${modules.length} 个启用模块，要点如下：${parts.join('；')}。`
    : `本简历版本「${version.name}」暂无可摘要的模块内容。`

  const integrations = await getIntegrations()
  let summary = ruleSummary
  let generator = 'rules'
  let reason = integrations.ai.resumeSummary ? null : 'AI 摘要已在集成配置中关闭'
  let model = null

  if (integrations.ai.resumeSummary && modelAvailable()) {
    let reservation = null
    try {
      const aiData = await ai.read()
      const prompt = activePrompt(aiData.prompts, '简历解析')
      model = modelOf(aiData)
      const material = modules
        .map((m) => `## ${m.title}\n${m.summary ?? ''}\n${(m.items ?? []).map((x) => `- ${x}`).join('\n')}`)
        .join('\n\n')
      const messages = [
        { role: 'system', content: `${prompt.body}\n只输出摘要正文，不要添加任何原文没有的经历或数字。` },
        { role: 'user', content: `简历版本：${version.name}\n\n${material}` },
      ]
      const promptText = messages.map((m) => m.content).join(' ')
      reservation = await reservePaid('system:resume-summary', 'resume-summary', estimateTokens(promptText) + 400)
      const run = await streamModel(messages, { model })
      const generated = String(run.text ?? '').trim()
      if (generated.length < 10) throw new Error('模型返回内容过短')
      summary = generated.slice(0, 600)
      generator = 'model'
      await settlePaid(reservation, {
        model,
        tokens: run.usage.promptTokens + run.usage.completionTokens,
        cost: costOf(run.usage.promptTokens, run.usage.completionTokens, model),
        units: { feature: 'resume-summary' },
        ok: true,
        estimated: !run.usage.promptTokens,
      })
      reservation = null
    } catch (err) {
      reason = err?.message ?? '模型调用失败'
      if (reservation) await settlePaid(reservation, { model, ok: false, estimated: true }).catch(() => {})
    }
  } else if (integrations.ai.resumeSummary && !modelAvailable()) {
    reason = '未配置模型密钥，已降级规则模板'
  }

  const record = {
    versionId,
    summary,
    basis,
    generator,
    model,
    reason,
    createdAt: new Date().toISOString(),
  }
  await resume.update((d) => {
    d.summaries = d.summaries ?? []
    d.summaries.unshift(record)
    d.summaries = d.summaries.slice(0, 50)
  })
  return { summary, basis, generator, model, reason }
}
