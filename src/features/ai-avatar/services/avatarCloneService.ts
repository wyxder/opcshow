import type { CharacterStyle } from '../components/ai/types'
import { apiUrl, serverConfig } from '@/services/config'

export interface CloneAvatarParams {
  imageUrl: string
  style: CharacterStyle
  gender?: string
  signal?: AbortSignal
}

export interface CloneAvatarResult {
  url: string
  error?: string
}

const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const cancel = () => { clearTimeout(timer); reject(new Error('形象生成已取消')) }
  const timer = setTimeout(() => { signal.removeEventListener('abort', cancel); resolve() }, ms)
  if (signal.aborted) cancel()
  else signal.addEventListener('abort', cancel, { once: true })
})

/**
 * 形象生成只调用同源服务端网关；ModelScope 密钥与任务轮询由服务端负责。
 */
export const avatarCloneService = {
  async cloneAvatar({ imageUrl, style, signal }: CloneAvatarParams): Promise<CloneAvatarResult> {
    if (!serverConfig.enabled) return { url: '', error: '形象生成需要服务端网关，请配置 VITE_API_BASE' }
    try {
      const deadline = AbortSignal.timeout(300000)
      const runSignal = signal ? AbortSignal.any([signal, deadline]) : deadline
      const submit = await fetch(apiUrl('/api/ai/avatar/image'), {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.any([runSignal, AbortSignal.timeout(45000)]),
        body: JSON.stringify({ imageUrl, style }),
      })
      if (!submit.ok) throw new Error('形象生成任务提交失败')
      const submitData = await submit.json()
      const taskId = String(submitData.taskId ?? '')
      if (!taskId) throw new Error('形象生成任务缺少 id')

      for (let i = 0; i < 60; i += 1) {
        if (runSignal.aborted) throw new Error('形象生成已取消')
        await sleep(Math.min(1500 * (i + 1), 5000), runSignal)
        const poll = await fetch(apiUrl(`/api/ai/avatar/image/${encodeURIComponent(taskId)}`), {
          credentials: 'include',
          headers: { 'X-Task-Token': String(submitData.taskToken || '') },
          signal: AbortSignal.any([runSignal, AbortSignal.timeout(15000)]),
        })
        if (!poll.ok) continue
        const data = await poll.json()
        if (data.status === 'SUCCEED') {
          const url = Array.isArray(data.images) ? data.images[0] : ''
          if (!url) throw new Error('形象生成成功但没有返回图片')
          // Persist the generated image locally so an expiring supplier URL cannot break a saved avatar.
          const imageResponse = await fetch(url, { signal: AbortSignal.any([runSignal, AbortSignal.timeout(15000)]) })
          if (!imageResponse.ok) throw new Error('生成图片下载失败，请重新查询')
          const blob = await imageResponse.blob()
          if (!blob.type.startsWith('image/') || blob.size > 8 * 1024 * 1024) throw new Error('图片格式或大小不符合保存要求')
          const localUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob) })
          return { url: localUrl }
        }
        if (data.status === 'FAILED') throw new Error('形象生成任务失败')
      }
      throw new Error('形象生成超时，请稍后重试')
    } catch (err) {
      return { url: '', error: err instanceof Error ? err.message : '形象生成失败' }
    }
  },
}
