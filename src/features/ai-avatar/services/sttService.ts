import { useSentioAsrStore } from '../lib/sentioStore'
import { apiUrl, serverConfig } from '@/services/config'

/**
 * Service to handle Speech-to-Text (STT) using Silicon Flow API (SenseVoiceSmall)
 */
export class STTService {
  private request: AbortController | null = null
  private generation = 0
  private pendingStop: ((reason: Error) => void) | null = null
  cancel() {
    this.generation++
    this.pendingStop?.(new Error('录音已取消'))
    this.pendingStop = null
    this.request?.abort()
    this.cleanupVAD()
    if (this.mediaRecorder) { this.mediaRecorder.onstop = null; if (this.mediaRecorder.state === 'recording') this.mediaRecorder.stop(); this.mediaRecorder.stream.getTracks().forEach((t) => t.stop()) }
    this.mediaRecorder = null; this.audioChunks = []
  }
  private mediaRecorder: MediaRecorder | null = null
  private audioChunks: Blob[] = []
  private audioContext: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private checkSilenceInterval: any = null
  private voiceDetected = false
  private silenceStartTime: number | null = null

  /**
   * Start recording audio from the microphone
   */
  async startRecording(onSilenceDetected?: () => void): Promise<void> {
    this.cancel()
    const generation = this.generation
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (generation !== this.generation) { stream.getTracks().forEach((t) => t.stop()); return }
      this.mediaRecorder = new MediaRecorder(stream)
      this.audioChunks = []

      this.mediaRecorder.ondataavailable = (event) => {
        this.audioChunks.push(event.data)
      }

      this.mediaRecorder.start()

      if (onSilenceDetected) {
        this.setupVAD(stream, onSilenceDetected)
      }
    } catch (error) {
      console.error('Failed to start recording:', error)
      throw error
    }
  }

  private setupVAD(stream: MediaStream, onSilenceDetected: () => void) {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
      if (!AudioCtx) return

      this.audioContext = new AudioCtx()
      const source = this.audioContext.createMediaStreamSource(stream)
      this.analyser = this.audioContext.createAnalyser()
      this.analyser.fftSize = 512
      source.connect(this.analyser)

      const bufferLength = this.analyser.fftSize
      const dataArray = new Float32Array(bufferLength)

      this.voiceDetected = false
      this.silenceStartTime = null

      const SILENCE_THRESHOLD = 0.012
      const SILENCE_DURATION = 1500 // 1.5 seconds

      const checkAudio = () => {
        if (!this.analyser || !this.mediaRecorder || this.mediaRecorder.state !== 'recording') {
          return
        }

        this.analyser.getFloatTimeDomainData(dataArray)

        let sum = 0
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i] * dataArray[i]
        }
        const rms = Math.sqrt(sum / bufferLength)

        if (rms > SILENCE_THRESHOLD) {
          if (!this.voiceDetected) {
            console.log('Voice activity detected: RMS =', rms)
            this.voiceDetected = true
          }
          this.silenceStartTime = null
        } else if (this.voiceDetected) {
          if (!this.silenceStartTime) {
            this.silenceStartTime = Date.now()
          } else {
            const silenceDuration = Date.now() - this.silenceStartTime
            if (silenceDuration > SILENCE_DURATION) {
              console.log('Silence duration met. Auto-stopping...')
              this.cleanupVAD()
              onSilenceDetected()
              return
            }
          }
        }

        this.checkSilenceInterval = requestAnimationFrame(checkAudio)
      }

      this.checkSilenceInterval = requestAnimationFrame(checkAudio)
    } catch (e) {
      console.error('Failed to setup VAD:', e)
    }
  }

  private cleanupVAD() {
    if (this.checkSilenceInterval) {
      cancelAnimationFrame(this.checkSilenceInterval)
      this.checkSilenceInterval = null
    }
    if (this.audioContext) {
      this.audioContext.close().catch(console.error)
      this.audioContext = null
    }
    this.analyser = null
    this.voiceDetected = false
    this.silenceStartTime = null
  }

  /**
   * Stop recording and get the transcribed text
   */
  async stopRecording(): Promise<string> {
    this.cleanupVAD()
    return new Promise((resolve, reject) => {
      const recorder = this.mediaRecorder
      if (!recorder) return reject(new Error('No media recorder found'))
      const stream = recorder.stream
      this.pendingStop = reject

      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop())
        try {
          const audioBlob = new Blob(this.audioChunks, { type: recorder.mimeType || 'audio/webm' })
          resolve(await this.transcribe(audioBlob))
        } catch (error) {
          reject(error)
        } finally {
          // 无论上传 / 转写成功还是失败，都必须释放麦克风与 AudioContext。
          stream.getTracks().forEach(track => track.stop())
          this.cleanupVAD()
          this.mediaRecorder = null
          this.audioChunks = []
          this.pendingStop = null
        }
      }

      try {
        recorder.stop()
        stream.getTracks().forEach(track => track.stop())
      } catch (error) {
        stream.getTracks().forEach(track => track.stop())
        this.mediaRecorder = null
        reject(error)
      }
    })
  }

  /**
   * Transcribe audio blob using Silicon Flow API or Third Party configurations
   */
  async transcribe(audioBlob: Blob): Promise<string> {
    const asrStore = useSentioAsrStore.getState()
    if (!asrStore.enable) return ''
    if (!serverConfig.enabled) throw new Error('语音识别需要服务端网关，请配置 VITE_API_BASE')

    this.request?.abort()
    const controller = new AbortController()
    this.request = controller
    const timer = window.setTimeout(() => controller.abort(), 60 * 1000)
    try {
      const response = await fetch(apiUrl('/api/ai/avatar/stt?filename=record.webm'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': audioBlob.type || 'audio/webm' },
        body: audioBlob,
        signal: controller.signal,
      })
      if (!response.ok) throw new Error('语音识别服务暂时不可用')
      const data = await response.json()
      return data.text || ''
    } catch (error) {
      console.error('Transcription error:', error)
      throw new Error('语音识别服务暂时不可用')
    } finally {
      window.clearTimeout(timer)
    }
  }
}

export const sttService = new STTService()
