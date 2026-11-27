import { apiUrl, serverConfig } from '@/services/config'
import { ragEngine } from '../lib/ragEngine'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface AvatarChatOptions {
  context?: string
  signal?: AbortSignal
}

/**
 * 数字人客户端只调用同源服务端网关，不再读取任何 VITE_* 供应商密钥。
 * 系统提示词、密钥、限流与配额统一由 server/routes/avatar.mjs 负责。
 */
export const aiService = {
  getAvatar: (type: 'digital' | 'learning' = 'digital') => {
    if (type === 'learning') {
      return '/vibe_images/person/girl/girl.png'
    }
    return '/vibe_images/person/girl/girl.png'
  },

  findRelevantContext: (query: string, allArticles?: any[], currentArticle?: any) => {
    let context = ragEngine.search(query)

    if (currentArticle) {
      context = `【当前正在阅读文章】\n标题：${currentArticle.title}\n内容：${currentArticle.excerpt || ''}\n${currentArticle.content || ''}\n\n${context}`
    }

    const userProfile = ragEngine.getUserProfileContext()
    return `用户信息：\n${userProfile}\n\n检索到的相关知识/记录：\n${context || '（未找到直接相关的个人资产）'}`
  },

  async streamChat(
    messages: ChatMessage[],
    onChunk: (chunk: string) => void,
    options: AvatarChatOptions = {},
  ) {
    if (!serverConfig.enabled) throw new Error('数字人需要服务端网关，请配置 VITE_API_BASE')

    const history = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-20)
      .map((m) => ({ role: m.role, content: String(m.content ?? '').slice(0, 6000) }))
    if (!history.some((m) => m.role === 'user')) throw new Error('没有可发送的用户消息')

    let response: Response
    try {
      response = await fetch(apiUrl('/api/ai/avatar/chat'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        signal: options.signal,
        body: JSON.stringify({
          messages: history,
          context: String(options.context ?? '').slice(0, 16000),
        }),
      })
    } catch {
      throw new Error('数字人服务暂时不可用，请稍后再试')
    }

    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      const code = data?.code ? `（${data.code}）` : ''
      throw new Error(`数字人服务暂时不可用${code}`)
    }
    if (!response.body) throw new Error('数字人服务没有返回内容')

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || !trimmed.startsWith('data:')) continue
        const payload = trimmed.slice(5).trim()
        if (!payload || payload === '[DONE]') continue
        try {
          const json = JSON.parse(payload)
          const content = json.choices?.[0]?.delta?.content || ''
          if (content) onChunk(content)
        } catch {
          /* 半包，等下一行 */
        }
      }
    }
  },

  async simulateStreaming(text: string, onChunk: (chunk: string) => void) {
    const chars = Array.from(text)
    for (let i = 0; i < chars.length; i++) {
      onChunk(chars[i])
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  },
}