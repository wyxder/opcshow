import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { resumeModules, resumeParse, resumeVersions } from '@/admin/data'
import {
  AButton,
  AdminModal,
  Badge,
  EmptyState,
  Field,
  IconButton,
  Input,
  LoadState,
  Meter,
  PageTitle,
  Panel,
  ReadOnlyNotice,
  Status,
  TableHead,
  Tabs,
  Toggle,
} from '@/admin/ui'
import { cn, newId } from '@/lib/utils'
import {
  createResumeVersion,
  deleteResumeVersion,
  getResumeState,
  restoreResumeVersion,
  saveResumeModules,
  type ResumeModule,
  type ResumeVersion,
} from '@/services/admin'
import {
  getCapabilities,
  getLatestParse,
  syncResumeFromParse,
  type Capabilities,
} from '@/services/adminx'
import { serverConfig } from '@/services/config'
import { apiJson } from '@/services/http'
import { ConfirmDialog } from '@/admin/components/ConfirmDialog'

type Tab = 'parse' | 'modules' | 'versions'
type Job = {
  id: string
  status: string
  result?: { fileName?: string; fields?: { key: string; value: string; confidence: number }[]; engine?: string }
  error?: string
}
type ParseField = { key: string; value: string; confidence: number; evidence?: string; rule?: string }
type LatestParse = {
  jobId: string
  finishedAt: string | null
  fileName: string
  engine: string
  fields: ParseField[]
  modulesCount: number
}

const real = serverConfig.enabled
const DEMO_NOTE = '当前未配置服务端（VITE_API_BASE），解析、模块调整、版本创建 / 恢复 / 删除均已禁用。'

const asText = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)
const asCount = (v: unknown) => (typeof v === 'number' ? v : 0)
const asFields = (v: unknown): ParseField[] =>
  Array.isArray(v)
    ? v
      .filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
      .map((r) => ({ key: asText(r.key), value: asText(r.value), confidence: asCount(r.confidence), evidence: asText(r.evidence), rule: asText(r.rule) }))
    : []

/** 服务端返回的是开放对象，这里收敛成页面需要的视图，避免把 unknown 当真实数据渲染 */
const toLatestParse = (raw: Record<string, unknown> | null): LatestParse | null => {
  if (!raw) return null
  return {
    jobId: asText(raw.jobId),
    finishedAt: typeof raw.finishedAt === 'string' ? raw.finishedAt : null,
    fileName: asText(raw.fileName, 'resume.txt'),
    engine: asText(raw.engine, 'local-rules'),
    fields: asFields(raw.fields),
    modulesCount: Array.isArray(raw.modules) ? raw.modules.length : 0,
  }
}

const seedModules: ResumeModule[] = resumeModules.map((m, i) => ({
  id: `seed_${i}`,
  title: m.title,
  summary: m.desc,
  items: Array.from({ length: m.count }, (_, k) => `示例条目 ${k + 1}`),
  enabled: m.enabled,
}))
const seedVersions: ResumeVersion[] = resumeVersions.map((v, i) => ({
  id: `seedv_${i}`,
  name: v.version,
  note: v.note,
  source: 'seed',
  createdAt: `${v.date}T00:00:00.000Z`,
  modules: [],
}))

const fmtDate = (iso?: string) => {
  const d = new Date(iso ?? '')
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('zh-CN')
}

export default function ResumeAdminPage({
  tab,
  setTab,
  show,
}: {
  tab: Tab
  setTab: (t: Tab) => void
  show: (m: string) => void
}) {
  const [modules, setModules] = useState<ResumeModule[]>(real ? [] : seedModules)
  const [versions, setVersions] = useState<ResumeVersion[]>(real ? [] : seedVersions)
  const [loading, setLoading] = useState(real)
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<ResumeVersion | null>(null)
  const [summaryState, setSummaryState] = useState<{
    name: string
    summary: string
    basis: string[]
    generator?: string
    model?: string | null
    reason?: string | null
  } | null>(null)
  const [summaryBusy, setSummaryBusy] = useState<string | null>(null)

  const [capabilities, setCapabilities] = useState<Capabilities | null>(null)
  const [latestParse, setLatestParse] = useState<LatestParse | null>(null)
  const [latestLoading, setLatestLoading] = useState(real)
  const [latestError, setLatestError] = useState('')
  const [syncResult, setSyncResult] = useState<{ modules: number; from: string } | null>(null)

  const parsePoll = useRef<AbortController | null>(null)
  useEffect(() => () => parsePoll.current?.abort(), [])
  const [parsing, setParsing] = useState(false)
  const [fields, setFields] = useState<ParseField[] | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [jobNote, setJobNote] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const lastText = useRef('')

  const [rollback, setRollback] = useState<ResumeVersion | null>(null)
  const [releasing, setReleasing] = useState(false)
  const [release, setRelease] = useState({ name: '', note: '' })
  const [addOpen, setAddOpen] = useState(false)
  const [addDraft, setAddDraft] = useState({ title: '', summary: '' })
  const [formError, setFormError] = useState('')

  const load = useCallback(async (spinner = true) => {
    if (!real) {
      setModules(seedModules)
      setVersions(seedVersions)
      setDirty(false)
      setLoading(false)
      setError('')
      return
    }
    if (spinner) setLoading(true)
    setError('')
    try {
      const state = await getResumeState()
      if (state) {
        setModules(state.modules)
        setVersions(state.versions)
        setDirty(false)
      }
    } catch (err) {
      setError(`简历数据加载失败：${(err as Error).message}`)
    } finally {
      if (spinner) setLoading(false)
    }
  }, [])

  /** 载入服务端最近一次成功解析的结果（GET /api/admin/resume/parse/latest） */
  const loadLatest = useCallback(async (spinner = true) => {
    if (!real) {
      setLatestParse(null)
      setLatestLoading(false)
      setLatestError('')
      return
    }
    if (spinner) setLatestLoading(true)
    setLatestError('')
    try {
      setLatestParse(toLatestParse(await getLatestParse()))
    } catch (err) {
      setLatestError(`最近解析结果加载失败：${(err as Error).message}`)
    } finally {
      if (spinner) setLatestLoading(false)
    }
  }, [])

  const loadCapabilities = useCallback(async () => {
    setCapabilities(await getCapabilities())
  }, [])

  useEffect(() => {
    void load()
    void loadLatest()
    void loadCapabilities()
  }, [load, loadLatest, loadCapabilities])

  const enabledCount = modules.filter((m) => m.enabled).length

  const move = (index: number, dir: -1 | 1) => {
    if (!real) return
    const next = [...modules]
    const target = index + dir
    if (target < 0 || target >= next.length) return
      ;[next[index], next[target]] = [next[target], next[index]]
    setModules(next)
    setDirty(true)
  }

  const submitParse = async (input: { text?: string; fileBase64?: string }, name: string) => {
    if (!real) return show('未配置服务端，解析不可用')
    if (!input.fileBase64 && (input.text ?? '').trim().length < 10) return show('文本太短，至少 10 个字符')
    parsePoll.current?.abort()
    const controller = new AbortController()
    parsePoll.current = controller
    setParsing(true)
    setJobNote(null)
    try {
      const job = await apiJson<Job>('/api/resume/parse', {
        method: 'POST',
        body: JSON.stringify({ ...input, fileName: name }),
      })
      for (let i = 0; i < 20; i += 1) {
        if (controller.signal.aborted) return
        const cur = await apiJson<Job>(`/api/jobs/${job.id}`, { signal: controller.signal })
        if (cur.status === 'completed') {
          setFields(cur.result?.fields ?? null)
          setFileName(cur.result?.fileName ?? name)
          setJobNote(`服务端解析（${cur.result?.engine ?? 'local-rules'}）：${cur.result?.fields?.length ?? 0} 个字段`)
          setSyncResult(null)
          await Promise.all([load(false), loadLatest(false)])
          show('解析完成，模块与版本已写入服务端')
          return
        }
        if (['dead', 'failed', 'cancelled'].includes(cur.status)) {
          setJobNote(`任务失败：${cur.error ?? '未知原因'}`)
          show(`解析失败：${cur.error ?? '未知原因'}`)
          return
        }
        await new Promise((r) => window.setTimeout(r, 600))
      }
      setJobNote('任务仍在队列中，可稍后刷新查看')
      show('解析任务已提交，仍在处理')
    } catch (err) {
      if (controller.signal.aborted) return
      setJobNote(`解析失败：${(err as Error).message}`)
      show(`解析失败：${(err as Error).message}`)
    } finally {
      setParsing(false)
    }
  }

  const runParse = () => {
    if (!real) return show('未配置服务端，解析不可用')
    if (lastText.current) return void submitParse({ text: lastText.current }, fileName ?? 'resume.txt')
    fileRef.current?.click()
  }

  /** File → base64：PDF/DOCX 需要原始字节交给服务端 pdfjs / mammoth 抽取文本。 */
  const fileToBase64 = async (file: File): Promise<string> => {
    const buffer = await file.arrayBuffer()
    let binary = ''
    const bytes = new Uint8Array(buffer)
    const chunk = 0x8000
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
    }
    return btoa(binary)
  }

  const pickFile = async (file: File | undefined) => {
    if (!file) return
    const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
    if (!['txt', 'md', 'markdown', 'pdf', 'docx'].includes(ext)) return show('仅支持 .txt / .md / .pdf / .docx 简历')
    // 服务端 JSON 请求上限 6 MB；base64 膨胀约 1/3，原文件限制 4 MB 留出余量
    if (file.size > 4 * 1024 * 1024) return show('文件不能超过 4 MB')
    setFileName(file.name)
    if (['txt', 'md', 'markdown'].includes(ext)) {
      const text = await file.text()
      lastText.current = text
      await submitParse({ text }, file.name)
      return
    }
    lastText.current = ''
    const fileBase64 = await fileToBase64(file)
    await submitParse({ fileBase64 }, file.name)
  }

  const saveModules = async () => {
    if (!real) return show('未配置服务端，无法保存')
    if (!dirty) return show('没有需要保存的修改')
    if (saving) return
    setSaving(true)
    try {
      setModules(await saveResumeModules(modules))
      setDirty(false)
      show('模块顺序与开关已保存')
    } catch (err) {
      show(`保存失败：${(err as Error).message}`)
    } finally {
      setSaving(false)
    }
  }

  /** 把服务端最近一次解析结果里的 modules 真正写入简历模块（POST /api/admin/resume/sync） */
  const syncFromParse = async () => {
    if (!real) return show('未配置服务端，不能同步')
    if (!latestParse) return show('请先在解析页运行一次')
    if (busy) return
    setBusy('sync-parse')
    try {
      const res = await syncResumeFromParse()
      setSyncResult({ modules: res.modules, from: res.from })
      await load(false)
      show(`已同步 ${res.modules} 个模块到简历（来源任务 ${res.from}）`)
    } catch (err) {
      show(`同步失败：${(err as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  const createVersion = async () => {
    if (!real) return setFormError(DEMO_NOTE)
    if (!release.name.trim()) return setFormError('版本名不能为空')
    if (busy) return
    setBusy('version-create')
    setFormError('')
    try {
      await createResumeVersion({ name: release.name.trim(), note: release.note.trim(), modules })
      setReleasing(false)
      await load(false)
      show(`已创建版本 ${release.name.trim()}`)
    } catch (err) {
      setFormError(`创建失败：${(err as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  const confirmRollback = async () => {
    if (!rollback) return
    if (!real) return show('未配置服务端，不能恢复版本')
    if (busy) return
    setBusy('version-restore')
    try {
      await restoreResumeVersion(rollback.id)
      setRollback(null)
      await load(false)
      show('已恢复该版本的模块')
    } catch (err) {
      show(`恢复失败：${(err as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  const removeVersion = async (v: ResumeVersion) => {
    if (!real) return show('未配置服务端，不能删除版本')
    setConfirmDelete(v)
  }

  const doRemoveVersion = async (v: ResumeVersion) => {
    if (busy) return
    setBusy(`version-delete-${v.id}`)
    try {
      await deleteResumeVersion(v.id)
      await load(false)
      show('版本已删除')
    } catch (err) {
      show(`删除失败：${(err as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  /** 按版本生成摘要：模型优先，失败降级规则模板；来源与降级原因由服务端如实返回 */
  const genSummary = async (v: ResumeVersion) => {
    if (!real) return show('未配置服务端，不能生成摘要')
    if (summaryBusy) return
    setSummaryBusy(v.id)
    try {
      const res = await apiJson<{
        summary: string
        basis: string[]
        generator?: string
        model?: string | null
        reason?: string | null
      }>('/api/admin/resume/summary', {
        method: 'POST',
        body: JSON.stringify({ versionId: v.id }),
      })
      setSummaryState({
        name: v.name,
        summary: res.summary,
        basis: res.basis ?? [],
        generator: res.generator,
        model: res.model ?? null,
        reason: res.reason ?? null,
      })
    } catch (err) {
      show(`摘要生成失败：${(err as Error).message}`)
    } finally {
      setSummaryBusy(null)
    }
  }

  const currentFile = fileName ?? (real ? latestParse?.fileName ?? '尚未上传简历文件' : resumeParse.file)
  const extracted: ParseField[] = real ? (latestParse?.fields ?? []) : resumeParse.extracted
  const hasParse = Boolean(fields || latestParse)

  // PDF / DOCX 入口依据服务端能力清单禁用，并把 reason 原位展示，不再等选完文件才提示
  const pdfParse = capabilities?.pdfParse
  const pdfDisabled = !real || pdfParse?.available !== true
  const pdfReason = !real
    ? '未配置服务端：PDF / DOCX 解析不可用（演示模式仅支持纯文本）'
    : !capabilities
      ? 'PDF / DOCX 解析能力状态未返回，暂不可用'
      : (pdfParse?.reason ?? 'PDF / DOCX 解析不可用')

  return (
    <div className="space-y-4">
      <PageTitle
        kicker="Resume"
        title="简历管理"
        desc={
          real
            ? '上传纯文本简历 → 服务端任务解析为结构化字段；模块开关决定前台简历的展示内容。'
            : '预置演示值（只读）：解析、模块调整与版本操作全部禁用，刷新后不会保存任何内容。'
        }
        right={
          <>
            <AButton icon={<Download size={13} />} onClick={() => window.open('/files/wyx-resume-print.html', '_blank')}>
              打印版
            </AButton>
            <AButton
              variant="primary"
              icon={parsing ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
              onClick={runParse}
              disabled={!real || parsing}
              title={real ? '' : '未配置服务端：解析不可用'}
            >
              {parsing ? '解析中…' : '重新解析'}
            </AButton>
          </>
        }
      />

      <ReadOnlyNotice show={!real}>
        {DEMO_NOTE} 当前简历文件、抽取字段、模块与版本列表均为预置演示值，仅用于预览版式。配置 <span className="font-mono text-[9.5px]">VITE_API_BASE</span> 并登录后自动启用。
      </ReadOnlyNotice>

      <Tabs
        value={tab}
        onChange={(v) => setTab(v as Tab)}
        items={[
          { key: 'parse', label: '解析' },
          { key: 'modules', label: '模块', count: enabledCount },
          { key: 'versions', label: '版本', count: versions.length },
        ]}
      />

      {tab === 'parse' && (
        <div className="grid gap-3 xl:grid-cols-[1.25fr_1fr]">
          <div className="space-y-3">
            <Panel kicker="Source" title="当前简历文件">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-dashed border-ink/25 bg-paper p-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-coral/15 text-admin-danger">
                  <FileText size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium">{currentFile}</p>
                  <p className="mt-0.5 font-mono text-[9.5px] text-admin-muted">
                    {real ? '支持 .pdf / .docx / .txt / .md（PDF 需含文本层，不做 OCR）' : `${resumeParse.size} · ${resumeParse.pages} 页 · 预置演示值`}
                  </p>
                </div>
                <Status>{parsing ? '解析中' : hasParse ? '已解析' : real ? '未解析' : resumeParse.state}</Status>
              </div>
              {jobNote && <p className="mt-2 font-mono text-[9.5px] leading-relaxed text-admin-muted">{jobNote}</p>}
              <input
                ref={fileRef}
                type="file"
                accept=".txt,.md,.markdown,.pdf,.docx"
                className="hidden"
                onChange={(e) => {
                  void pickFile(e.target.files?.[0])
                  e.target.value = ''
                }}
              />

              <div className="mt-3 rounded-xl border-1.5 border-ink/20 p-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-admin-muted">解析进度</span>
                  <span className="font-mono text-[10.5px]">{parsing ? '进行中…' : real ? (hasParse ? '100%' : '0%') : '预置'}</span>
                </div>
                <Meter
                  value={parsing ? 62 : real ? (hasParse ? 100 : 0) : 100}
                  color={parsing ? 'rgb(var(--c-amber))' : real && !hasParse ? 'rgb(var(--c-ink))' : 'rgb(var(--c-teal))'}
                  className="mt-2 h-2"
                />
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    ['解析耗时', real ? (hasParse ? '见任务记录' : '—') : '4.2s · 预置演示值'],
                    ['识别准确率', real ? (hasParse ? '按字段置信度' : '—') : '96% · 预置演示值'],
                    ['结构化字段', real ? String(extracted.length) : `${extracted.length} · 预置演示值`],
                    ['使用引擎', real ? (latestParse?.engine || '—') : '预置演示值'],
                  ].map(([l, v]) => (
                    <div key={l} className="rounded-lg border border-ink/10 bg-paper px-2 py-1.5">
                      <p className="text-[9.5px] text-admin-muted">{l}</p>
                      <p className="mt-0.5 font-mono text-[11px] font-medium">{v}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <AButton
                  icon={parsing ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                  onClick={runParse}
                  disabled={!real || parsing}
                  title={real ? '' : '未配置服务端：解析不可用'}
                >
                  {parsing ? '解析中…' : '用文本规则重新解析'}
                </AButton>
                <AButton
                  onClick={() => fileRef.current?.click()}
                  disabled={!real || parsing}
                  title={real ? '上传 .pdf / .docx / .txt / .md 简历' : '未配置服务端：上传不可用'}
                >
                  上传简历文件
                </AButton>
                <AButton disabled={pdfDisabled || parsing} title={pdfReason} onClick={() => fileRef.current?.click()}>
                  上传 PDF / DOCX
                </AButton>
                <span className="w-full font-mono text-[9.5px] leading-snug text-admin-muted">{pdfReason}</span>
              </div>
            </Panel>

            <Panel kicker="Pipeline" title="解析流水线" desc={real ? '真实链路：上传文件 → 文本抽取 → 规则字段识别 → 模块与版本写入服务端' : '预置演示值：未配置服务端时仅用于预览版式'}>
              <ol className="relative space-y-3 pl-5">
                <span className="absolute left-[5px] top-1 h-[calc(100%-8px)] w-px bg-ink/15" />
                {[
                  ['文件上传与格式校验', 'PDF / DOCX / TXT / MD · 单文件 ≤ 4 MB'],
                  ['文本抽取', 'pdfjs（PDF 文本层）/ mammoth（DOCX）/ 本地 UTF-8'],
                  ['结构化字段识别', `${real ? (latestParse ? `${latestParse.fields.length} 个字段` : '尚未解析') : '预置演示值'}`],
                  ['模块与版本归档', `${real ? (latestParse ? `${latestParse.modulesCount} 个模块` : '尚未归档') : '预置演示值'}`],
                ].map(([title, note], i) => (
                  <li key={title} className="relative">
                    <span className="absolute -left-5 top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full border border-admin-teal bg-cream" />
                    <p className="flex items-center justify-between text-[11.5px] font-medium">
                      {title} <span className="font-mono text-[9.5px] text-admin-muted">{real && latestParse ? '已完成' : i < 2 ? '就绪' : '待执行'}</span>
                    </p>
                    <p className="mt-0.5 text-[10px] text-admin-muted">{note}</p>
                  </li>
                ))}
              </ol>
            </Panel>
          </div>

          <div className="space-y-3">
            <Panel
              kicker="Latest Parse"
              title="最近一次解析结果"
              desc={real ? '来自服务端最近一次成功解析的任务；同步会把该结果的模块真正写入简历模块' : '预置演示值：以下为预置演示字段，不代表真实简历'}
              right={
                <Badge tone={latestParse ? 'teal' : 'neutral'}>
                  {real ? (latestParse ? '服务端结果' : '未解析') : '预置演示值'} · {extracted.length} 个字段
                </Badge>
              }
            >
              <LoadState
                loading={latestLoading}
                error={latestError}
                onRetry={() => void loadLatest()}
                label="正在加载最近解析结果…"
              >
                {real && latestParse && (
                  <div className="mb-3 rounded-lg border border-ink/15 bg-paper px-3 py-2 font-mono text-[9.5px] leading-relaxed text-admin-muted">
                    <p>任务 {latestParse.jobId || '—'} · 完成于 {fmtDate(latestParse.finishedAt ?? undefined)}</p>
                    <p className="mt-0.5">文件 {latestParse.fileName} · 引擎 {latestParse.engine} · 可同步模块 {latestParse.modulesCount} 个</p>
                  </div>
                )}
                {extracted.length === 0 ? (
                  <EmptyState title="还没有解析结果" desc="上传 .txt / .md 简历并解析后，这里会显示最近一次的真实字段" />
                ) : (
                  <div className="space-y-2.5">
                    {extracted.map((e) => (
                      <div key={e.key} className="rounded-lg border border-ink/15 px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-admin-muted">{e.key}</span>
                          <span className={cn('font-mono text-[9.5px]', e.confidence >= 95 ? 'text-admin-teal' : 'text-admin-amber')}>规则命中 · 待核对</span>
                        </div>
                        <p className="mt-1 text-[11.5px] leading-snug">{e.value}</p>
                        <p className="mt-1 text-xs text-admin-muted">{e.rule || '来源：上传文本的本地提取规则'}</p>
                        {e.evidence && <blockquote className="mt-2 whitespace-pre-wrap border-l-2 border-ink/20 pl-2 text-xs text-admin-muted">{e.evidence}</blockquote>}
                      </div>
                    ))}
                  </div>
                )}
                <AButton
                  variant="primary"
                  className="mt-3 w-full"
                  icon={busy === 'sync-parse' ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                  onClick={() => void syncFromParse()}
                  disabled={!real || !latestParse || busy !== null}
                  title={real ? (latestParse ? '' : '请先在解析页运行一次') : '未配置服务端：不能同步'}
                >
                  {busy === 'sync-parse' ? '同步中…' : '同步到简历模块'}
                </AButton>
                {real && !latestParse && <p className="mt-1.5 text-center font-mono text-[9.5px] text-admin-muted">请先在解析页运行一次</p>}
                {syncResult && (
                  <p className="mt-1.5 text-center font-mono text-[9.5px] text-admin-teal">
                    已写入 {syncResult.modules} 个模块（来源任务 {syncResult.from}）
                  </p>
                )}
              </LoadState>
            </Panel>

            <Panel kicker="Logs" title="最近版本" desc={real ? '来自服务端 resume.versions' : '预置演示值（只读）'}>
              <LoadState loading={loading} error={error} onRetry={() => void load()}>
                <div className="space-y-1.5 text-[10.5px]">
                  {versions.slice(0, 4).map((v) => (
                    <div key={v.id} className="flex items-center justify-between gap-2 border-b border-ink/10 pb-1.5 last:border-0">
                      <span className="truncate font-mono text-admin-muted">{fmtDate(v.createdAt)}</span>
                      <span className="truncate">
                        {v.name} · {v.modules.length} 模块
                      </span>
                    </div>
                  ))}
                  {versions.length === 0 && <p className="py-3 text-center text-admin-muted">还没有版本</p>}
                </div>
              </LoadState>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'modules' && (
        <div className="grid gap-3 xl:grid-cols-[1.45fr_1fr]">
          <Panel
            kicker="Modules"
            title="简历模块"
            desc={real ? '开关控制前台展示；顺序即阅读顺序，上移 / 下移后保存即可生效' : '预置演示值（只读）：开关与顺序仅供预览，调整按钮已禁用'}
            right={
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={dirty ? 'amber' : 'neutral'}>{real ? (dirty ? '有未保存修改' : '已同步') : '预置演示值 · 只读'}</Badge>
                <Badge tone="neutral">
                  已启用 {enabledCount} / {modules.length}
                </Badge>
                <AButton
                  size="sm"
                  icon={<Plus size={11} />}
                  disabled={!real || saving}
                  title={real ? '' : '未配置服务端：不能新增'}
                  onClick={() => {
                    setAddDraft({ title: '', summary: '' })
                    setFormError('')
                    setAddOpen(true)
                  }}
                >
                  新增
                </AButton>
              </div>
            }
            flush
          >
            <LoadState loading={loading} error={error} onRetry={() => void load()} label="正在加载模块…">
              <div className="divide-y divide-ink/10">
                {modules.map((m, i) => (
                  <div key={m.id} className={cn('flex items-center gap-3 px-4 py-2.5', !m.enabled && 'opacity-55')}>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sand/60 text-ink/60">
                      <Sparkles size={14} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-[11.5px] font-medium">
                        {m.title}
                        <span className="font-mono text-[9px] text-admin-muted">{m.items.length} 项</span>
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-admin-muted">{m.summary || '—'}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <IconButton
                        label="上移"
                        disabled={!real || saving || i === 0}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp size={11} />
                      </IconButton>
                      <IconButton
                        label="下移"
                        disabled={!real || saving || i === modules.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown size={11} />
                      </IconButton>
                      <IconButton
                        label="删除"
                        disabled={!real || saving}
                        className="hover:border-coral/60 hover:text-admin-danger"
                        onClick={() => {
                          if (!real) return
                          setModules((l) => l.filter((x) => x.id !== m.id))
                          setDirty(true)
                          show('已从列表移除，请点「保存布局」写入服务端')
                        }}
                      >
                        <Trash2 size={11} />
                      </IconButton>
                    </div>
                    <Toggle
                      on={m.enabled}
                      label={m.title}
                      disabled={!real || saving}
                      onChange={(v) => {
                        if (!real) return
                        setModules((l) => l.map((x) => (x.id === m.id ? { ...x, enabled: v } : x)))
                        setDirty(true)
                      }}
                    />
                  </div>
                ))}
                {modules.length === 0 && <EmptyState title="还没有模块" desc="新增模块或解析简历后会出现在这里" />}
              </div>
            </LoadState>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 bg-paper px-4 py-2.5">
              <span className="text-[10px] text-admin-muted">
                {real ? (dirty ? '调整完成后记得保存，否则刷新会丢失' : '顺序与开关与服务端一致') : '预置演示值：调整按钮已禁用，刷新后不会保存'}
              </span>
              <AButton
                size="sm"
                variant="primary"
                disabled={!real || saving || !dirty}
                title={real ? '' : '未配置服务端：无法保存'}
                onClick={() => void saveModules()}
                icon={saving ? <Loader2 size={11} className="animate-spin" /> : undefined}
              >
                {saving ? '保存中…' : '保存布局'}
              </AButton>
            </div>
          </Panel>

          <div className="space-y-3">
            <Panel kicker="Preview" title="前台结构预览" desc="按当前启用顺序生成">
              <ol className="space-y-1.5">
                {modules
                  .filter((m) => m.enabled)
                  .map((m, i) => (
                    <li key={m.id} className="flex items-center gap-2 rounded-lg border border-ink/15 px-2.5 py-2">
                      <span className="font-mono text-[9.5px] text-admin-muted">{String(i + 1).padStart(2, '0')}</span>
                      <span className="flex-1 text-[11px]">{m.title}</span>
                      <span className="font-mono text-[9px] text-admin-muted">{m.items.length}</span>
                    </li>
                  ))}
                {modules.filter((m) => m.enabled).length === 0 && <p className="py-3 text-center text-[10.5px] text-admin-muted">没有启用的模块</p>}
              </ol>
            </Panel>

            <Panel kicker="Tips" title="展示建议">
              <ul className="space-y-2 text-[10.5px] leading-relaxed text-admin-muted">
                <li>· 投递研发岗时，把「项目经历」放在「教育经历」之前。</li>
                <li>· 自媒体数据属于加分项，论坛类投递可以关闭。</li>
                <li>· 兴趣标签建议保留，它让简历更像一个具体的人。</li>
              </ul>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'versions' && (
        <div className="space-y-3">
          <Panel
            kicker="Versions"
            title="版本历史"
            desc={real ? '每次导出 / 解析都会生成版本；恢复只影响前台展示的模块内容' : '预置演示值（只读）：版本来自预置演示数据，刷新后不会保存'}
            flush
            right={
              <AButton
                size="sm"
                variant="primary"
                disabled={!real}
                title={real ? '' : '未配置服务端：不能创建版本'}
                onClick={() => {
                  setRelease({ name: `v${versions.length + 1}`, note: '' })
                  setFormError('')
                  setReleasing(true)
                }}
              >
                发布新版本
              </AButton>
            }
          >
            <LoadState loading={loading} error={error} onRetry={() => void load()} label="正在加载版本…">
              <div className="overflow-x-auto no-scrollbar">
                <div className="admin-zebra min-w-[840px]">
                  <TableHead cols={['版本', '说明', '来源', '模块', '日期', '操作']} template="130px minmax(0,1fr) 76px 56px 150px 190px" />
                  {versions.map((v) => {
                    const removeKey = `version-delete-${v.id}`
                    const sourceLabel = v.source === 'parse' ? '解析' : v.source === 'manual' ? '手动' : '预置'
                    return (
                      <div
                        key={v.id}
                        className="grid grid-cols-[130px_minmax(0,1fr)_76px_56px_150px_190px] items-center gap-3 border-b border-ink/10 px-4 py-2.5 text-[11.5px] last:border-0 hover:bg-lime/20"
                      >
                        <span className="truncate font-mono text-[11px] font-medium">{v.name}</span>
                        <div className="min-w-0">
                          <p className="truncate" title={v.note}>
                            {v.note || '—'}
                          </p>
                          <p className="font-mono text-[9px] text-admin-muted">{v.source}</p>
                        </div>
                        <Badge tone={v.source === 'parse' ? 'teal' : 'neutral'}>{sourceLabel}</Badge>
                        <span className="font-mono text-[10px] text-admin-muted">{v.modules.length}</span>
                        <span className="font-mono text-[9.5px] text-admin-muted">{fmtDate(v.createdAt)}</span>
                        <div className="flex items-center justify-end gap-1">
                          <AButton size="sm" variant="ghost" disabled={!real || summaryBusy === v.id} title="按模块摘要生成" onClick={() => void genSummary(v)}>
                            {summaryBusy === v.id ? '生成中…' : '摘要'}
                          </AButton>
                          <AButton size="sm" variant="ghost" disabled={!real} onClick={async () => {
                            try { await apiJson(`/api/admin/resume/versions/${v.id}/publish`, { method: 'POST' }); show('已确认公开版本，可从 /api/resume/public.md 下载') }
                            catch (e) { show((e as Error).message) }
                          }}>公开</AButton>
                          <IconButton
                            label="下载 JSON"
                            onClick={() => {
                              const url = URL.createObjectURL(new Blob([JSON.stringify(v, null, 2)], { type: 'application/json' }))
                              const a = document.createElement('a')
                              a.href = url
                              a.download = `${v.name}.json`
                              a.click()
                              URL.revokeObjectURL(url)
                            }}
                          >
                            <Download size={11} />
                          </IconButton>
                          <AButton
                            size="sm"
                            variant="ghost"
                            disabled={!real}
                            title={real ? '' : '未配置服务端：不能恢复'}
                            onClick={() => setRollback(v)}
                          >
                            恢复
                          </AButton>
                          <IconButton
                            label="删除"
                            disabled={!real}
                            className="hover:border-coral/60 hover:text-admin-danger"
                            onClick={() => void removeVersion(v)}
                          >
                            {busy === removeKey ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
                          </IconButton>
                        </div>
                      </div>
                    )
                  })}
                  {versions.length === 0 && (
                    <div className="px-4">
                      <EmptyState title="还没有版本" desc="解析简历或发布新版本后会出现在这里" />
                    </div>
                  )}
                </div>
              </div>
            </LoadState>
          </Panel>

          <div className="grid gap-3 md:grid-cols-3">
            {[
              ['最新版本', versions[0]?.name ?? '—', versions[0] ? fmtDate(versions[0].createdAt) : '暂无'],
              ['版本数', String(versions.length), real ? '最多保留 50 个' : '预置演示值'],
              ['当前模块数', String(modules.length), `已启用 ${enabledCount}`],
            ].map(([l, v, n]) => (
              <div key={l} className="rounded-xl border border-ink/15 bg-cream px-4 py-3">
                <p className="text-[10px] text-admin-muted">{l}</p>
                <p className="mt-1.5 text-[20px] font-extrabold leading-none">{v}</p>
                <p className="mt-1.5 text-[9.5px] text-admin-muted">{n}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <AdminModal
        open={rollback !== null}
        onClose={() => {
          if (busy) return
          setRollback(null)
        }}
        title={`恢复版本 ${rollback?.name ?? ''}`}
        desc="恢复会把当前模块替换为该版本的模块快照"
        footer={
          <>
            <AButton disabled={busy !== null} onClick={() => setRollback(null)}>
              取消
            </AButton>
            <AButton
              variant="primary"
              icon={busy === 'version-restore' ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />}
              disabled={busy !== null}
              onClick={() => void confirmRollback()}
            >
              {busy === 'version-restore' ? '恢复中…' : '确认恢复'}
            </AButton>
          </>
        }
      >
        <p className="text-[12px] leading-relaxed text-admin-ink/80">
          将把「{rollback?.name}」的模块顺序与字段内容写回当前简历。已下载的旧文件不受影响。
        </p>
      </AdminModal>

      <AdminModal
        open={releasing}
        onClose={() => {
          if (busy) return
          setReleasing(false)
        }}
        title="发布新版本"
        desc="基于当前模块快照创建一个版本（不生成 PDF）"
        footer={
          <>
            <AButton disabled={busy !== null} onClick={() => setReleasing(false)}>
              取消
            </AButton>
            <AButton
              variant="primary"
              disabled={busy !== null}
              onClick={() => void createVersion()}
              icon={busy === 'version-create' ? <Loader2 size={12} className="animate-spin" /> : undefined}
            >
              {busy === 'version-create' ? '创建中…' : '创建'}
            </AButton>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="版本名">
            <Input value={release.name} onChange={(e) => setRelease({ ...release, name: e.target.value })} disabled={busy !== null} />
          </Field>
          <Field label="变更说明">
            <Input
              value={release.note}
              onChange={(e) => setRelease({ ...release, note: e.target.value })}
              placeholder="例如：补充 RSI 闭环与 42 个用例"
              disabled={busy !== null}
            />
          </Field>
          {formError && <p className="text-[11px] text-admin-danger">{formError}</p>}
        </div>
      </AdminModal>

      <AdminModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="新增简历模块"
        footer={
          <>
            <AButton onClick={() => setAddOpen(false)}>取消</AButton>
            <AButton
              variant="primary"
              onClick={() => {
                if (!real) return setFormError(DEMO_NOTE)
                if (!addDraft.title.trim()) return setFormError('模块名不能为空')
                setModules((l) => [
                  ...l,
                  { id: newId('m'), title: addDraft.title.trim(), summary: addDraft.summary.trim(), items: [], enabled: true },
                ])
                setDirty(true)
                setAddOpen(false)
                show('已添加到列表，请点「保存布局」写入服务端')
              }}
            >
              添加
            </AButton>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="模块名">
            <Input
              autoFocus
              value={addDraft.title}
              onChange={(e) => setAddDraft({ ...addDraft, title: e.target.value })}
              placeholder="例如：开源项目"
            />
          </Field>
          <Field label="摘要">
            <Input
              value={addDraft.summary}
              onChange={(e) => setAddDraft({ ...addDraft, summary: e.target.value })}
              placeholder="一句话说明这个模块展示什么"
            />
          </Field>
          {formError && <p className="text-[11px] text-admin-danger">{formError}</p>}
        </div>
      </AdminModal>
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="确认删除版本"
        description="删除后不可恢复。"
        impact={confirmDelete ? `将删除版本「${confirmDelete.name}」。` : undefined}
        confirmText="删除"
        danger
        onConfirm={() => {
          const v = confirmDelete
          setConfirmDelete(null)
          if (v) void doRemoveVersion(v)
        }}
        onClose={() => setConfirmDelete(null)}
      />
      <AdminModal
        open={Boolean(summaryState)}
        onClose={() => setSummaryState(null)}
        title="简历摘要"
        desc={summaryState?.name}
        footer={<AButton variant="primary" onClick={() => setSummaryState(null)}>关闭</AButton>}
      >
        {summaryState && (
          <div className="space-y-3 text-[12px] leading-relaxed text-ink/85">
            <p className="whitespace-pre-line">{summaryState.summary}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={summaryState.generator === 'model' ? 'teal' : 'neutral'}>
                {summaryState.generator === 'model' ? '模型生成' : '规则模板'}
              </Badge>
              {summaryState.model && <span className="font-mono text-[10px] text-admin-muted">{summaryState.model}</span>}
            </div>
            {summaryState.basis.length > 0 && (
              <p className="font-mono text-[10px] text-admin-muted">依据字段：{summaryState.basis.join('、')}</p>
            )}
            {summaryState.reason && <p className="text-[10px] text-admin-muted">说明：{summaryState.reason}</p>}
          </div>
        )}
      </AdminModal>
    </div>
  )
}
