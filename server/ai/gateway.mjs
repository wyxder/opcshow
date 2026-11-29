/**
 * 模型网关（fx.md A-01 / A-02）。
 *
 * OpenAI 兼容：POST {AI_BASE_URL}/chat/completions，stream=true。
 * · 密钥只在服务端 env，前端零密钥
 * · 首 token / 总超时都转成可重试的上游超时，而不是直接中断
 * · 只对 429 / 5xx / 网络错误重试；4xx 参数或鉴权错误不重试
 * · 未收到 [DONE] / finish_reason 视为断流，避免半截回答被当成成功
 */
import { env, hasModelKey } from '../lib/env.mjs'

export const modelAvailable = hasModelKey

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504])

export async function streamModel(messages, { signal, model, config = env.ai } = {}) {
  if (!config.apiKey || !config.baseUrl) throw Object.assign(new Error('未配置模型密钥'), { status: 503, code: 'MODEL_UNAVAILABLE' })

  let lastError = null
  for (let attempt = 1; attempt <= 1; attempt += 1) {
    try {
      return await once(messages, { signal, model, config })
    } catch (err) {
      lastError = err
      if (signal?.aborted) throw Object.assign(new Error('请求已取消'), { name: 'AbortError', status: 499, code: 'ABORTED' })
      const retryable = err?.retryable === true || RETRYABLE_STATUS.has(Number(err?.status))
      if (!retryable || attempt === 2) break
    }
  }
  throw Object.assign(new Error(`模型不可用：${lastError?.message ?? 'unknown'}`), {
    status: RETRYABLE_STATUS.has(Number(lastError?.status)) ? 503 : (lastError?.status || 503),
    code: 'MODEL_UNAVAILABLE',
    cause: lastError,
  })
}

async function once(messages, { signal, model, config }) {
  const controller = new AbortController()
  let timeoutReason = ''
  const onAbort = () => controller.abort()
  if (signal?.aborted) controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })
  const timeout = setTimeout(() => {
    timeoutReason = 'total'
    controller.abort()
  }, env.ai.timeoutMs)
  let firstTokenTimer = setTimeout(() => {
    timeoutReason = 'first-token'
    controller.abort()
  }, env.ai.firstTokenMs)

  try {
    const res = await fetch(`${config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({
        model: model || env.ai.model,
        messages,
        stream: true,
        max_tokens: env.ai.maxOutputTokens,
        temperature: 0.3,
      }),
    })
    if (!res.ok || !res.body) {
      throw Object.assign(new Error(`上游 HTTP ${res.status}`), {
        status: res.status,
        code: 'UPSTREAM_ERROR',
        retryable: RETRYABLE_STATUS.has(res.status),
      })
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let text = ''
    let promptTokens = 0
    let completionTokens = 0
    let sawDone = false
    let truncated = false
    let malformed = false

    for (; ;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (!payload) continue
        if (payload === '[DONE]') {
          sawDone = true
          continue
        }
        try {
          const json = JSON.parse(payload)
          const delta = json.choices?.[0]?.delta?.content ?? ''
          const finish = json.choices?.[0]?.finish_reason
          if (json.usage) {
            promptTokens = json.usage.prompt_tokens ?? promptTokens
            completionTokens = json.usage.completion_tokens ?? completionTokens
          }
          if (finish === 'length' || finish === 'content_filter') truncated = true
          if (finish) sawDone = true
          if (delta) {
            if (firstTokenTimer) {
              clearTimeout(firstTokenTimer)
              firstTokenTimer = null
            }
            text += delta
          }
        } catch {
          malformed = true
        }
      }
    }

    if (!sawDone || truncated || malformed) {
      throw Object.assign(new Error('上游流未正常结束'), {
        status: 502,
        code: 'UPSTREAM_STREAM_INCOMPLETE',
        retryable: true,
      })
    }
    if (!text.trim()) throw Object.assign(new Error('上游返回空内容'), { status: 502, retryable: false })
    return { text, usage: { promptTokens: promptTokens || 0, completionTokens: completionTokens || 0 } }
  } catch (err) {
    if (timeoutReason) {
      throw Object.assign(new Error(timeoutReason === 'first-token' ? '上游首 token 超时' : '上游总超时'), {
        status: 504,
        code: 'UPSTREAM_TIMEOUT',
        retryable: true,
      })
    }
    throw err
  } finally {
    clearTimeout(timeout)
    if (firstTokenTimer) clearTimeout(firstTokenTimer)
    signal?.removeEventListener('abort', onAbort)
  }
}
