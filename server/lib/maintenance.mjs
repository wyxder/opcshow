import { mkdir, writeFile, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { getStores, backupSnapshot } from './store.mjs'
import { encodeBackup } from './backup.mjs'
import { env } from './env.mjs'
import { logEvent } from './http.mjs'

let running = false
export async function recoverJobs() {
  await (await getStores()).jobs.update((data) => {
    for (const job of data.jobs) if (['pending', 'running'].includes(job.status)) {
      job.status = 'failed'; job.error = '服务重启中断了任务，可在任务诊断中手动重试'; job.finishedAt = new Date().toISOString()
    }
  })
}
export async function runMaintenance() {
  if (running) return
  running = true
  const { settings } = await getStores()
  try {
    const plan = (await settings.read()).backupPlan
    if (!plan?.enabled) return
    if (plan.lastError && Date.now() - Date.parse(plan.lastAttemptAt || 0) < 15 * 60000) return
    const now = new Date(), date = now.toISOString().slice(0, 10)
    if (plan.lastRunAt?.startsWith(date) || now.toISOString().slice(11, 16) < plan.time) return
    const backup = await encodeBackup(await backupSnapshot({ includeSensitive: true }))
    const dir = join(env.dataDir, 'backups')
    await mkdir(dir, { recursive: true })
    const name = `backup-auto-${now.toISOString().replace(/[:.]/g, '-')}.json`
    await writeFile(join(dir, name), JSON.stringify(backup), { mode: 0o600 })
    await settings.update((d) => { d.backupPlan.lastRunAt = now.toISOString(); d.backupPlan.lastError = null; d.backupPlan.lastBackupId = name })
    const names = (await readdir(dir)).filter((n) => /^backup-auto-.*\.json$/.test(n)).sort().reverse()
    for (const old of names.slice(plan.retain || 7)) await rm(join(dir, old))
  } catch (err) {
    logEvent('error', 'backup.scheduled.failed', { error: err.message })
    await settings.update((d) => { if (d.backupPlan) { d.backupPlan.lastError = err.message; d.backupPlan.lastAttemptAt = new Date().toISOString() } })
  } finally { running = false }
}
