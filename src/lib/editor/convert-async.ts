import type { Section } from '@/data/articles'
import { markdownToSections } from './md-to-sections'
export function convertAsync(markdown: string, existing: Section[]) {
  if (markdown.length < 50000 || typeof Worker === 'undefined') return Promise.resolve(markdownToSections(markdown, { existing }))
  return new Promise<ReturnType<typeof markdownToSections>>((resolve, reject) => {
    const worker = new Worker(new URL('./markdown.worker.ts', import.meta.url), { type: 'module' })
    const timer = window.setTimeout(() => { worker.terminate(); reject(new Error('大文档转换超时，请拆分正文')) }, 15000)
    const finish = () => { clearTimeout(timer); worker.terminate() }
    worker.onmessage = ({ data }) => { finish(); if (data.error) reject(new Error(data.error)); else resolve(data.result) }
    worker.onerror = () => { finish(); reject(new Error('大文档转换失败，请重试')) }
    worker.postMessage({ id: 1, markdown, existing })
  })
}
