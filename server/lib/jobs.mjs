/**
 * 解析任务队列（design.md 2.1.3-(3)）。
 *
 * 状态机：queued → running → completed / dead；queued 可取消；dead 可重试；进程重启把遗留 running 置 dead。
 * input 保存可重放信息（text / fileName），重试复用同一 input，支持断点重跑。
 */
import { getStores } from './store.mjs'

const MAX_ATTEMPTS = 2
const now = () => new Date().toISOString()
const workers = new Map()

export function registerWorker(type, fn) {
    workers.set(type, fn)
}

function schedule(id, delayMs = 0) {
    setTimeout(async () => {
        const { jobs } = await getStores()
        const data = await jobs.read()
        const snapshot = data.jobs.find((x) => x.id === id)
        if (!snapshot || ['cancelled', 'completed'].includes(snapshot.status)) return
        const worker = workers.get(snapshot.type)
        await jobs.update((d) => {
            const j = d.jobs.find((x) => x.id === id)
            if (j && j.status === 'queued') {
                j.status = 'running'
                j.startedAt = now()
            }
        })
        let attempt = snapshot.attempts || 0
        while (attempt < MAX_ATTEMPTS) {
            attempt += 1
            try {
                if (!worker) throw new Error(`未知任务类型 ${snapshot.type}`)
                const live = (await jobs.read()).jobs.find((x) => x.id === id)
                if (live?.status === 'cancelled') return
                const result = await worker(snapshot.input, snapshot)
                await jobs.update((d) => {
                    const j = d.jobs.find((x) => x.id === id)
                    if (!j || j.status === 'cancelled') return
                    j.status = 'completed'
                    j.attempts = attempt
                    j.result = result
                    j.error = null
                    j.finishedAt = now()
                })
                return
            } catch (err) {
                const dead = attempt >= MAX_ATTEMPTS
                await jobs.update((d) => {
                    const j = d.jobs.find((x) => x.id === id)
                    if (!j || j.status === 'cancelled') return
                    j.attempts = attempt
                    j.error = err?.message ?? '解析失败'
                    if (dead) {
                        j.status = 'dead'
                        j.finishedAt = now()
                    }
                })
                if (dead) return
            }
        }
    }, delayMs)
}

export async function pushJob(type, input, opts = {}) {
    const { jobs } = await getStores()
    let created = false
    const job = await jobs.update((data) => {
        if (opts.fingerprint) {
            const prev = data.jobs.find((j) => j.fingerprint === opts.fingerprint && ['queued', 'running', 'completed'].includes(j.status))
            if (prev) return prev
        }
        const item = {
            id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            type,
            fingerprint: opts.fingerprint ?? null,
            status: 'queued',
            attempts: 0,
            input,
            createdAt: now(),
            startedAt: null,
            finishedAt: null,
            result: null,
            error: null,
        }
        data.jobs.unshift(item)
        data.jobs = data.jobs.slice(0, 500)
        created = true
        return item
    })
    if (created) schedule(job.id, opts.delayMs ?? 0)
    return { id: job.id, status: job.status }
}

export async function getJob(id) {
    const { jobs } = await getStores()
    return (await jobs.read()).jobs.find((j) => j.id === id) ?? null
}

/** 仅失败 / 死信可重试：重置为 queued，复用原 input，重新调度。 */
export async function retryJob(id) {
    const { jobs } = await getStores()
    const job = await getJob(id)
    if (!job) throw Object.assign(new Error('任务不存在'), { status: 404, code: 'NOT_FOUND' })
    if (!['dead', 'failed'].includes(job.status)) {
        throw Object.assign(new Error('当前任务状态不可重试'), { status: 409, code: 'JOB_NOT_RETRYABLE' })
    }
    await jobs.update((d) => {
        const j = d.jobs.find((x) => x.id === id)
        if (!j) return
        j.status = 'queued'
        j.attempts = 0
        j.error = null
        j.finishedAt = null
        j.result = null
    })
    schedule(id)
    return { id, status: 'queued' }
}

/** 仅排队中可取消；运行中取消会留下半写状态，故拒绝。 */
export async function cancelJob(id) {
    const { jobs } = await getStores()
    const job = await getJob(id)
    if (!job) throw Object.assign(new Error('任务不存在'), { status: 404, code: 'NOT_FOUND' })
    if (job.status !== 'queued') {
        throw Object.assign(new Error('仅排队中的任务可取消'), { status: 409, code: 'JOB_NOT_RETRYABLE' })
    }
    await jobs.update((d) => {
        const j = d.jobs.find((x) => x.id === id)
        if (j) {
            j.status = 'cancelled'
            j.finishedAt = now()
        }
    })
    return { id, status: 'cancelled' }
}

/** 启动时把遗留 running 任务置为 dead（进程重启中断），返回处理数量。 */
export async function recoverJobs() {
    const { jobs } = await getStores()
    let count = 0
    await jobs.update((d) => {
        for (const j of d.jobs) {
            if (j.status === 'running') {
                j.status = 'dead'
                j.error = '进程重启，任务中断'
                j.finishedAt = now()
                count += 1
            }
        }
    })
    return count
}