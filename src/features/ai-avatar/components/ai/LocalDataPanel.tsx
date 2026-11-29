import { useState } from 'react'
import { loadLocal, saveLocalBatch } from '../../lib/local-data'

const keys = ['ai_chat_sessions', 'ai_cloned_voice', 'ai_cloned_avatar'] as const
export function LocalDataPanel() {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (work: () => Promise<void>) => { setBusy(true); try { await work() } catch (e) { setNote((e as Error).message) } finally { setBusy(false) } }
  return <section className="space-y-3 border-t border-ink/20 pt-4">
    <h3 className="font-bold">本机数据备份与恢复</h3><p className="text-sm">备份包含对话、参考音频与形象，仅保存到你选择的本机文件。请妥善保管。</p>
    <button disabled={busy} className="btn-ink" onClick={() => void run(async () => {
      const records = Object.fromEntries(await Promise.all(keys.map(async (key) => [key, await loadLocal(key)])))
      const url = URL.createObjectURL(new Blob([JSON.stringify({ schemaVersion: 1, records })], { type: 'application/json' }))
      const link = document.createElement('a'); link.href = url; link.download = 'avatar-local-backup.json'; link.click(); URL.revokeObjectURL(url); setNote('备份文件已生成')
    })}>导出全部本机数据</button>
    <label className="block">恢复备份（覆盖本机记录）<input disabled={busy} type="file" accept="application/json" onChange={(event) => {
      const file = event.target.files?.[0]
      if (!file) return
      void run(async () => {
        if (file.size > 32 * 1024 * 1024) throw new Error('备份超过 32 MB')
        const data = JSON.parse(await file.text())
        if (data.schemaVersion !== 1 || !data.records || !Array.isArray(data.records.ai_chat_sessions)) throw new Error('备份格式无效')
        if (!data.records.ai_chat_sessions.every((s: { id?: unknown; messages?: unknown }) => typeof s?.id === 'string' && Array.isArray(s.messages) && s.messages.every((m: { content?: unknown; role?: unknown }) => typeof m?.content === 'string' && ['user', 'assistant'].includes(String(m.role))))) throw new Error('对话数据无效')
        const voice = data.records.ai_cloned_voice
        if (voice != null && (typeof voice.id !== 'string' || typeof voice.name !== 'string' || typeof voice.audioUrl !== 'string' || !Number.isFinite(voice.duration) || voice.duration < 0 || typeof voice.base64Audio !== 'string' || typeof voice.referenceText !== 'string')) throw new Error('参考音频数据无效')
        const avatar = data.records.ai_cloned_avatar
        const safeUrl = (url: unknown) => typeof url === 'string' && /^(https?:\/\/|\/(?!\/)|data:image\/)/.test(url)
        if (avatar != null && (typeof avatar.id !== 'string' || typeof avatar.name !== 'string' || !['image', 'video', '3d', 'live2d'].includes(avatar.type) || !['cartoon', 'realistic', 'hidden'].includes(avatar.style) || !safeUrl(avatar.url) || (avatar.originalUrl && !safeUrl(avatar.originalUrl)) || (avatar.styleUrls && !Object.values(avatar.styleUrls).every(safeUrl)))) throw new Error('形象数据无效')
        for (const session of data.records.ai_chat_sessions) if (typeof session.title !== 'string' || !Number.isFinite(session.timestamp) || typeof session.characterName !== 'string' || !session.messages.every((m: { id?: unknown; timestamp?: unknown }) => typeof m.id === 'string' && Number.isFinite(m.timestamp))) throw new Error('会话元数据无效')
        for (const key of keys) if (new Blob([JSON.stringify(data.records[key])]).size > 16 * 1024 * 1024) throw new Error('单类数据超过 16 MB')
        await saveLocalBatch(Object.fromEntries(keys.map((key) => [key, data.records[key] ?? null])))
        window.dispatchEvent(new Event('wyx:local-restored')); setNote('恢复完成')
      })
    }} /></label>
    <button disabled={busy} onClick={() => void run(async () => { await saveLocalBatch(Object.fromEntries(keys.map((key) => [key, key === 'ai_chat_sessions' ? [] : null]))); window.dispatchEvent(new Event('wyx:local-restored')); setNote('本机对话、参考音频和形象已清空') })}>清空本机数据</button>
    <p role="status">{note}</p>
  </section>
}
