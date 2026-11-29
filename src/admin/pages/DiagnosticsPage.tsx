import { useState } from 'react'
import { apiJson } from '@/services/http'
export default function DiagnosticsPage() {
  const [jobId, setJobId] = useState('')
  const [data, setData] = useState<unknown>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const load = async (path: string) => { setLoading(true); setError(''); try { setData(await apiJson(path)) } catch (e) { setError((e as Error).message) } finally { setLoading(false) } }
  return <div className="space-y-4"><h1 className="text-xl font-bold">运行诊断</h1><div className="flex gap-3 flex-wrap">
    {[['系统指标', '/api/admin/metrics'], ['审计日志', '/api/admin/audit'], ['AI 评测', '/api/ai/eval'], ['任务状态', '/api/jobs'], ['备份计划', '/api/admin/backup-plan']].map(([title, path]) => <button className="btn-ink" key={path} disabled={loading} onClick={() => void load(path)}>{title}</button>)}
  </div><div className="flex gap-2"><input aria-label="任务 ID" placeholder="输入任务 ID" value={jobId} onChange={(e) => setJobId(e.target.value)} />{['retry', 'cancel'].map((action) => <button disabled={loading || !jobId} key={action} onClick={() => { setLoading(true); void apiJson('/api/jobs/' + encodeURIComponent(jobId) + '/' + action, { method: 'POST' }).then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false)) }}>{action === 'retry' ? '重试失败任务' : '取消待执行任务'}</button>)}</div>{loading && <p role="status">正在读取…</p>}{error && <p role="alert">{error}</p>}{data !== null && <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap rounded-xl bg-cream p-4 text-xs">{JSON.stringify(data, null, 2)}</pre>}</div>
}
