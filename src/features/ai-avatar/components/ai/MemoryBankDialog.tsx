import { LocalDataPanel } from './LocalDataPanel'
import { Modal } from '@/components/ui/Modal'
import type { ChatSession } from './HistoryDialog'

export function MemoryBankContent({ sessions }: { sessions: ChatSession[]; isDark?: boolean }) {
  const messages = sessions.flatMap((s) => s.messages)
  const userMessages = messages.filter((m) => m.role === 'user')
  const rows = [['已保存对话', sessions.length], ['你的消息', userMessages.length], ['助手消息', messages.filter((m) => m.role === 'assistant').length], ['输入字符', userMessages.reduce((n, m) => n + m.content.length, 0)]]
  return <div className="space-y-4 text-ink">
    <p className="text-sm">以下统计来自本机已保存的对话。未进行人格、能力或价值观推断。</p>
    <dl className="grid grid-cols-2 gap-3">{rows.map(([label, value]) => <div key={label} className="rounded-xl border border-ink/20 p-4"><dt>{label}</dt><dd className="text-2xl font-bold">{value}</dd></div>)}</dl>
    <ol className="space-y-2">{sessions.slice(0, 10).map((s) => <li key={s.id}>{s.title} · {s.messages.length} 条 · {new Date(s.timestamp).toLocaleDateString()}</li>)}</ol>
    {!sessions.length && <p>暂无已保存对话。</p>}
    <button className="btn-ink" onClick={() => {
      const url = URL.createObjectURL(new Blob([JSON.stringify({ schemaVersion: 1, sessions }, null, 2)], { type: 'application/json' }))
      const a = document.createElement('a'); a.href = url; a.download = 'avatar-conversations.json'; a.click(); URL.revokeObjectURL(url)
    }}>导出本机对话</button>
    <LocalDataPanel />
  </div>
}
export function MemoryBankDialog({ isOpen, onClose, sessions }: { isOpen: boolean; onClose: () => void; sessions: ChatSession[] }) {
  return <Modal open={isOpen} onClose={onClose} title="对话统计与导出"><div className="p-6"><MemoryBankContent sessions={sessions} /></div></Modal>
}
