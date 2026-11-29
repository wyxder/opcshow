import type { VoiceModel } from '../components/ai/types'
import { convertMp3ArrayBufferToWavArrayBuffer } from '../lib/audioUtils'
import { useSentioTtsStore } from '../lib/sentioStore'
import { apiUrl, serverConfig } from '@/services/config'

/**
 * Service to handle Text-to-Speech (TTS) using Silicon Flow API
 */

export class TTSService {
  private audio: HTMLAudioElement | null = null
  private controller: AbortController | null = null
  private generation = 0
  private audioUrl: string | null = null
  private isPlaying: boolean = false
  private live2dAudioInterval: any = null

  /**
   * Convert text to speech and play it
   */
  async speak(
    text: string,
    voiceModel?: VoiceModel | null,
    onStart?: () => void,
    onEnd?: () => void,
    isLive2dActive?: boolean
  ): Promise<void> {
    const ttsStore = useSentioTtsStore.getState()
    if (!ttsStore.enable) throw new Error('请先开启语音合成')
    if (!serverConfig.enabled) {
      throw new Error('语音合成需要服务端网关')
    }

    // Stop any current playback
    this.stop()
    const generation = this.generation

    try {
      // Filter out emojis and special characters for better TTS quality
      const cleanText = text.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '').trim()
      if (!cleanText) return

      const requestBody = {
        text: cleanText,
        voiceId: voiceModel?.id || 'fnlp/MOSS-TTSD-v0.5:anna',
        referenceAudio: voiceModel?.isCloned && voiceModel.base64Audio
          ? (voiceModel.base64Audio.startsWith('data:') ? voiceModel.base64Audio : `data:audio/wav;base64,${voiceModel.base64Audio}`)
          : '',
        referenceText: voiceModel?.referenceText || '你好，很高兴认识你！',
      }

      const controller = new AbortController()
      this.controller = controller
      const timer = window.setTimeout(() => controller.abort(), 60 * 1000)
      let response: Response
      try {
        response = await fetch(apiUrl('/api/ai/avatar/tts'), {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify(requestBody),
        })
      } finally {
        window.clearTimeout(timer)
      }

      if (!response.ok) throw new Error('TTS 服务暂时不可用')
      const audioBlob = await response.blob()
      if (controller.signal.aborted || generation !== this.generation) return

      if (isLive2dActive) {
        // =============== LIVE2D 口型同步核心适配 ===============
        // Live2D 运行时只在真正需要口型时加载，不进入 /ai 首包。
        const { Live2dManager } = await import('../lib/live2d/live2dManager')
        const manager = Live2dManager.getInstance()
        const mp3ArrayBuffer = await audioBlob.arrayBuffer();
        // 1. 将 MP3 转为 WAV PCM 格式以进行振幅解析
        const wavArrayBuffer = await convertMp3ArrayBufferToWavArrayBuffer(mp3ArrayBuffer);
        if (generation !== this.generation) return

        // 2. 将音频载入 Live2D 口型队列
        manager.pushAudioQueue(wavArrayBuffer);

        this.isPlaying = true;
        if (onStart) onStart();

        // 3. 定时检测 Live2D 播放器状态以模拟 onEnd 事件
        this.live2dAudioInterval = setInterval(() => {
          if (!manager.isAudioPlaying()) {
            clearInterval(this.live2dAudioInterval);
            this.isPlaying = false;
            if (onEnd) onEnd();
          }
        }, 150);

      } else {
        // =============== 标准多媒体播放路径 ===============
        const audioUrl = URL.createObjectURL(audioBlob)
        this.audioUrl = audioUrl
        this.audio = new Audio(audioUrl)
        this.isPlaying = true
        if (onStart) onStart()

        this.audio.onended = () => {
          this.isPlaying = false
          if (onEnd) onEnd()
          URL.revokeObjectURL(audioUrl)
        }

        this.audio.onerror = () => {
          this.isPlaying = false
          if (onEnd) onEnd()
        }

        await this.audio.play()
      }
    } catch (error) {
      if (generation !== this.generation) return
      console.error('TTS Error:', error)
      this.isPlaying = false
      if (onEnd) onEnd()
      throw error
    }
  }

  /**
   * Stop current playback
   */
  stop(): void {
    this.generation += 1
    this.controller?.abort()
    this.controller = null
    if (this.audioUrl) URL.revokeObjectURL(this.audioUrl)
    this.audioUrl = null
    // 停止 Live2D 音频播放；运行时尚未加载时无需触发额外下载。
    void import('../lib/live2d/live2dManager')
      .then(({ Live2dManager }) => Live2dManager.getInstance().stopAudio())
      .catch(() => {
        /* Live2D 未加载或已释放 */
      });
    if (this.live2dAudioInterval) {
      clearInterval(this.live2dAudioInterval);
      this.live2dAudioInterval = null;
    }

    if (this.audio) {
      this.audio.pause()
      this.audio.currentTime = 0
      this.audio.onended = null
      this.audio.onerror = null
      this.audio = null
    }
    this.isPlaying = false
  }

  /**
   * Check if audio is currently playing
   */
  isCurrentlyPlaying(): boolean {
    return this.isPlaying
  }
}

export const ttsService = new TTSService()
