import { mkdir, open, readFile, rm } from 'node:fs/promises'
import { unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { env } from './env.mjs'

// JSON stores deliberately support one API process per data directory.
export async function acquireInstanceLock() {
  await mkdir(env.dataDir, { recursive: true })
  const path = join(env.dataDir, '.instance.lock')
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const handle = await open(path, 'wx', 0o600)
      await handle.writeFile(JSON.stringify({ pid: process.pid, schemaVersion: 1, startedAt: new Date().toISOString() }))
      await handle.close()
      process.once('exit', () => { try { unlinkSync(path) } catch {} })
      return
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      const owner = JSON.parse(await readFile(path, 'utf8'))
      let alive = true
      try { process.kill(owner.pid, 0) } catch (e) { if (e.code === 'ESRCH') alive = false }
      if (alive) throw new Error('该数据目录已有 API 实例运行，JSON 存储禁止多实例写入')
      await rm(path)
    }
  }
  throw new Error('无法取得数据目录实例锁')
}
