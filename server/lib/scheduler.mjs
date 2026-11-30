/**
 * 备份计划调度器（design.md 2.1.3-(5) / 任务 9.5）。
 *
 * 进程内 60s 心跳调用 runMaintenance：读取 backupPlan，到点执行加密备份、
 * 按 retain 清理旧自动备份、失败写 lastError（15 分钟内不重试）。
 */
import { runMaintenance } from './maintenance.mjs'
import { logEvent } from './http.mjs'

let timer = null

export function startScheduler(intervalMs = 60_000) {
    if (timer) return timer
    timer = setInterval(() => {
        runMaintenance().catch((err) => logEvent('error', 'scheduler.error', { error: err?.message }))
    }, intervalMs)
    timer.unref?.()
    return timer
}

export function stopScheduler() {
    if (timer) {
        clearInterval(timer)
        timer = null
    }
}