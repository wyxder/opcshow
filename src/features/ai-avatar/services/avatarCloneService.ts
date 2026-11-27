import type { CharacterStyle } from '../components/ai/types'
import { apiUrl, serverConfig } from '@/services/config'

export interface CloneAvatarParams {
  imageUrl: string
  style: CharacterStyle
  gender?: string
}

export interface CloneAvatarResult {
  url: string
  error?: string
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * 形象生成只调用同源服务端网关；ModelScope 密钥与任务轮询由服务端负责。
 */
export const avatarCloneService = {
  async cloneAvatar({ imageUrl, style }: CloneAvatarParams): Promise<CloneAvatarResult> {
    if (!serverConfig.enabled) return { url: '', error: '形象生成需要服务端网关，请配置 VITE_API_BASE' }
    try {
      const controller = new AbortController()
      const timer = window.setTimeout(() => controller.abort(), 45 * 1000)
      let submit: Response
      try {
        submit = await fetch(apiUrl('/api/ai/avatar/image'), {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ imageUrl, style }),
        })
      } finally {
        window.clearTimeout(timer)
      }
      if (!submit.ok) throw new Error('形象生成任务提交失败')
      const submitData = await submit.json()
      const taskId = String(submitData.taskId ?? '')
      if (!taskId) throw new Error('形象生成任务缺少 id')

      for (let i = 0; i < 60; i += 1) {
        await sleep(5000)
        const poll = await fetch(apiUrl(`/api/ai/avatar/image/${encodeURIComponent(taskId)}`), {
          credentials: 'include',
        })
        if (!poll.ok) continue
        const data = await poll.json()
        if (data.status === 'SUCCEED') {
          const url = Array.isArray(data.images) ? data.images[0] : ''
          if (!url) throw new Error('形象生成成功但没有返回图片')
          return { url }
        }
        if (data.status === 'FAILED') throw new Error('形象生成任务失败')
      }
      throw new Error('形象生成超时，请稍后重试')
    } catch (err) {
      return { url: '', error: err instanceof Error ? err.message : '形象生成失败' }
    }
  },
}