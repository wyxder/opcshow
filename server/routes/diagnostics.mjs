/**
 * 运行诊断聚合接口（design.md 2.2.2-G / 任务 10.1）。
 * 一次返回 metrics / audit / jobs / backupPlan / instance，供诊断页四态渲染。
 */
import { route } from '../lib/router.mjs'
import { sendJson } from '../lib/http.mjs'
import { getStores } from '../lib/store.mjs'
import { getSession, requireRole } from '../lib/auth.mjs'
import { env } from '../lib/env.mjs'

const startedAt = Date.now()

route('GET', '/api/admin/diagnostics', async ({ req, res }) => {
    requireRole(await getSession(req), ['admin'])
    const stores = await getStores()
    const [audit, jobsData, settings] = await Promise.all([stores.audit.read(), stores.jobs.read(), stores.settings.read()])
    const jobs = jobsData.jobs ?? []
    let instance = { locked: false, pid: null, startedAt: null }
    try {
        const { readFile } = await import('node:fs/promises')
        const { join } = await import('node:path')
        const raw = JSON.parse(await readFile(join(env.dataDir, '.instance.lock'), 'utf8'))
        instance = { locked: true, pid: raw.pid ?? null, startedAt: raw.startedAt ?? null }
    } catch {
        /* 无锁文件即视为未锁定 */
    }
    sendJson(res, 200, {
        metrics: {
            uptimeSec: Math.round((Date.now() - startedAt) / 1000),
            memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
            node: process.version,
            pid: process.pid,
            dataDir: env.dataDir,
        },
        audit: { total: (audit.logs ?? []).length, recent: (audit.logs ?? []).slice(0, 10) },
        jobs: {
            total: jobs.length,
            dead: jobs.filter((j) => j.status === 'dead').length,
            running: jobs.filter((j) => j.status === 'running').length,
        },
        backupPlan: settings.backupPlan ?? null,
        instance,
    })
})