/**
 * 简历模块与版本的持久化（后台「简历管理」三个 Tab 的真源）。
 *
 * 解析任务完成后会把识别出的字段写成一个版本；模块编辑与版本恢复都落 resume.json。
 */
import { getStores } from './store.mjs'

const newId = () => `rv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`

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
 * 规则模板兜底，输出 basis 列出引用来源；结果写入 resume.summaries。
 */
export async function generateSummary(versionId) {
  const { resume } = await getStores()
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
  const summary = parts.length
    ? `本简历版本「${version.name}」共 ${modules.length} 个启用模块，要点如下：${parts.join('；')}。`
    : `本简历版本「${version.name}」暂无可摘要的模块内容。`
  const record = { versionId, summary, basis, generator: 'rules', createdAt: new Date().toISOString() }
  await resume.update((d) => {
    d.summaries = d.summaries ?? []
    d.summaries.unshift(record)
    d.summaries = d.summaries.slice(0, 50)
  })
  return { summary, basis }
}
