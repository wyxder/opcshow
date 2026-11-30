import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { AButton, Badge, EmptyState, LoadState, PageTitle, Panel, TableHead } from '@/admin/ui'
import { serverConfig } from '@/services/config'
import { apiJson } from '@/services/http'

type AuditRow = { id?: string; actor?: string; action?: string; target?: string | null; ts?: string }
type Diagnostics = {
  metrics: { uptimeSec: number; memoryMb: number; node: string; pid: number; dataDir: string }
  audit: { total: number; recent: AuditRow[] }
  jobs: { total: number; dead: number; running: number }
  backupPlan: { enabled?: boolean; time?: string; retain?: number; lastRunAt?: string | null; lastError?: string | null } | null
  instance: { locked: boolean; pid: number | null; startedAt: string | null }
}

const fmt = (iso?: string | null) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('zh-CN')
}

export default function DiagnosticsPage({ show }: { show?: (m: string) => void }) {
  const real = serverConfig.enabled
  const [state, setState] = useState<Diagnostics | null>(null)
  const [loading, setLoading] = useState(real)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!real) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      setState(await apiJson<Diagnostics>('/api/admin/diagnostics'))
    } catch (e) {
      setError(`诊断数据加载失败：${(e as Error).message}`)
    } finally {
      setLoading(false)
    }
  }, [real])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="space-y-4">
      <PageTitle
        kicker="Diagnostics"
        title="运行诊断"
        desc={real ? '系统指标、审计、任务队列、备份计划与实例锁状态。' : '未接服务端：诊断依赖服务端 `/api/admin/diagnostics`。'}
        right={
          <AButton icon={<RefreshCw size={13} />} onClick={() => void load()} disabled={loading || !real}>
            {loading ? '读取中…' : '刷新'}
          </AButton>
        }
      />

      {!real ? (
        <Panel>
          <EmptyState title="演示模式" desc="未配置 VITE_API_BASE，运行诊断需服务端能力。" />
        </Panel>
      ) : (
        <LoadState loading={loading} error={error} onRetry={() => void load()} label="正在读取诊断数据…">
          {state ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: '运行时长', value: `${Math.floor(state.metrics.uptimeSec / 60)} 分` },
                  { label: '内存占用', value: `${state.metrics.memoryMb} MB` },
                  { label: 'Node', value: state.metrics.node },
                  { label: 'PID', value: String(state.metrics.pid) },
                ].map((k) => (
                  <div key={k.label} className="rounded-[18px] border-1.5 border-ink bg-cream px-3.5 py-3 shadow-hard-sm">
                    <p className="text-[10.5px] text-admin-muted">{k.label}</p>
                    <p className="mt-2 truncate font-display text-[22px] font-extrabold leading-none tracking-tight">{k.value}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-3 lg:grid-cols-3">
                <Panel kicker="Jobs" title="任务队列" desc="解析任务死信与运行中数量">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[['总数', state.jobs.total], ['运行中', state.jobs.running], ['死信', state.jobs.dead]].map(([l, v]) => (
                      <div key={l} className="rounded-lg bg-paper px-2 py-2">
                        <p className="text-[10px] text-admin-muted">{l}</p>
                        <p className="mt-1 font-display text-[18px] font-bold">{v}</p>
                      </div>
                    ))}
                  </div>
                </Panel>

                <Panel kicker="Instance lock" title="实例锁" desc="单实例串行写保护">
                  <Badge tone={state.instance.locked ? 'teal' : 'amber'}>{state.instance.locked ? '已锁定' : '未锁定'}</Badge>
                  <p className="mt-2 font-mono text-[10px] text-admin-muted">PID：{state.instance.pid ?? '—'}</p>
                  <p className="mt-1 font-mono text-[10px] text-admin-muted">启动于：{fmt(state.instance.startedAt)}</p>
                </Panel>

                <Panel kicker="Backup plan" title="备份计划" desc="定时加密备份">
                  {state.backupPlan ? (
                    <div className="space-y-1 text-[11px]">
                      <p>状态：<Badge tone={state.backupPlan.enabled ? 'teal' : 'neutral'}>{state.backupPlan.enabled ? '启用' : '停用'}</Badge></p>
                      <p className="text-admin-muted">执行时间：{state.backupPlan.time ?? '—'} · 保留 {state.backupPlan.retain ?? '—'} 份</p>
                      <p className="text-admin-muted">上次执行：{fmt(state.backupPlan.lastRunAt)}</p>
                      {state.backupPlan.lastError && <p className="text-admin-danger">最近错误：{state.backupPlan.lastError}</p>}
                    </div>
                  ) : (
                    <EmptyState title="未配置备份计划" />
                  )}
                </Panel>
              </div>

              <Panel kicker="Audit" title="最近审计" desc={`共 ${state.audit.total} 条`} flush>
                {state.audit.recent.length ? (
                  <div>
                    <TableHead cols={['时间', '操作者', '动作', '目标']} template="180px 120px minmax(0,1fr) minmax(0,1fr)" />
                    {state.audit.recent.map((r, i) => (
                      <div key={r.id ?? i} className="grid grid-cols-[180px_120px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3 border-b border-ink/10 px-4 py-2 text-[11px] last:border-0">
                        <span className="font-mono text-[10px] text-admin-muted">{fmt(r.ts)}</span>
                        <span className="truncate">{r.actor ?? '—'}</span>
                        <span className="truncate font-mono text-[10px]">{r.action ?? '—'}</span>
                        <span className="truncate text-admin-muted">{r.target ?? '—'}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-4 py-6">
                    <EmptyState title="暂无审计记录" />
                  </div>
                )}
              </Panel>
            </div>
          ) : (
            <EmptyState title="暂无诊断数据" desc="点击刷新重新读取" />
          )}
        </LoadState>
      )}
    </div>
  )
}
