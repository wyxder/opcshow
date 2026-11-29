import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
const dir = await mkdtemp(join(tmpdir(), 'wyx-core-'))
process.env.API_DATA_DIR = dir
process.env.BACKUP_KEY = 'isolated-core-backup-key-2026-only-12345'
const { JsonStore, getStores, backupSnapshot } = await import('../server/lib/store.mjs')
const { reservePaid, settlePaid, checkBudget } = await import('../server/ai/usage.mjs')
const { encodeBackup, decodeBackup, restoreAssets } = await import('../server/lib/backup.mjs')
const { chunkArticle, verifyReferences } = await import('../server/ai/rag.mjs')
const { validateContent } = await import('../server/lib/content-schema.mjs')
const { hashPassword } = await import('../server/lib/auth.mjs')
const { acquireInstanceLock } = await import('../server/lib/instance-lock.mjs')
const { recoverJobs, runMaintenance } = await import('../server/lib/maintenance.mjs')
await acquireInstanceLock()
await assert.rejects(acquireInstanceLock(), /已有 API 实例/)
console.log('✓ second writer rejected by data-directory lock')
const broken = join(dir, 'broken.json')
await writeFile(broken, '{broken')
const store = new JsonStore('broken.json', { values: [] })
await assert.rejects(store.read(), { code: 'STORE_CORRUPT' })
await assert.rejects(store.update((d) => { d.values = ['bad'] }), { code: 'STORE_CORRUPT' })
assert.equal(await readFile(broken, 'utf8'), '{broken')
console.log('✓ corrupted stores remain unchanged')
const stores = await getStores()
await stores.ai.update((d) => { d.models = [{ id: 'fixture', apiKey: 'must-not-export' }]; d.settings = { secretHash: 'must-not-export' } })
assert(!JSON.stringify(await backupSnapshot()).includes('must-not-export'))
await stores.ai.update((d) => { d.settings = { monthlyTokenBudget: 1000, dailyQuota: 50 }; d.usage = [] })
const reserved = await Promise.allSettled(Array.from({ length: 5 }, () => reservePaid('visitor', 'fixture', 300)))
assert.equal(reserved.filter((r) => r.status === 'fulfilled').length, 3)
for (const r of reserved) if (r.status === 'fulfilled') await settlePaid(r.value, { model: 'fixture', tokens: 250 })
await stores.ai.update((d) => { d.usage = [] })
assert.equal((await checkBudget()).used, 750)
console.log('✓ concurrent budget reservation and durable ledger')
await mkdir(join(dir, 'uploads'), { recursive: true })
await writeFile(join(dir, 'uploads', 'fixture.txt'), 'restorable bytes')
await stores.files.update((d) => { d.files.push({ id: 'fixture', storageKey: 'fixture.txt', status: 'published' }) })
await stores.users.update((d) => { d.users = [{ id: 'restore-admin', user: 'restore-admin', role: 'admin', active: true, passwordHash: hashPassword('Restore-Fixture-Only-2026') }] })
const encrypted = await encodeBackup(await backupSnapshot({ includeSensitive: true }))
assert.equal(encrypted.encrypted, true)
assert.equal(JSON.stringify(encrypted).includes('restorable bytes'), false)
const decoded = decodeBackup(encrypted)
await writeFile(join(dir, 'uploads', 'fixture.txt'), 'changed')
await restoreAssets(decoded)
assert.equal(await readFile(join(dir, 'uploads', 'fixture.txt'), 'utf8'), 'restorable bytes')
assert.throws(() => decodeBackup({ ...encrypted, tag: Buffer.alloc(16).toString('base64') }))
console.log('✓ encrypted backup asset recovery and tamper rejection')
const backupPath = join(dir, 'restore-fixture.json')
await writeFile(backupPath, JSON.stringify(encrypted))
const fresh = await mkdtemp(join(tmpdir(), 'wyx-restore-'))
const restored = spawnSync(process.execPath, ['--input-type=module', '-e', `
  import assert from 'node:assert/strict';
  import { readFile } from 'node:fs/promises';
  import { join } from 'node:path';
  import { decodeBackup, restoreBackup } from './server/lib/backup.mjs';
  import { getStores } from './server/lib/store.mjs';
  import { verifyPassword } from './server/lib/auth.mjs';
  const backup = decodeBackup(JSON.parse(await readFile(process.env.RESTORE_FIXTURE, 'utf8')));
  await restoreBackup(backup);
  const stores = await getStores();
  assert(verifyPassword('Restore-Fixture-Only-2026', (await stores.users.read()).users[0].passwordHash));
  assert((await stores.content.read()).articles.length > 0);
  assert.equal(await readFile(join(process.env.API_DATA_DIR, 'uploads', 'fixture.txt'), 'utf8'), 'restorable bytes');
  assert.deepEqual((await stores.sessions.read()).sessions, []);
  assert.deepEqual((await stores.ai.read()).sessions, []);
  await assert.rejects(restoreBackup({ ...backup, assets: [] }), { code: 'BACKUP_ASSET_MISSING' });
`], { env: { ...process.env, API_DATA_DIR: fresh, RESTORE_FIXTURE: backupPath }, encoding: 'utf8' })
assert.equal(restored.status, 0, restored.stderr)
console.log('✓ empty-directory encrypted restore: account, content, bytes, session reset; missing assets rejected')
await stores.jobs.update((d) => { d.jobs = [{ id: 'interrupted', status: 'running' }, { id: 'queued', status: 'pending' }, { id: 'done', status: 'completed' }] })
await recoverJobs()
assert.deepEqual((await stores.jobs.read()).jobs.map((j) => j.status), ['failed', 'failed', 'completed'])
await stores.settings.update((d) => { d.backupPlan = { enabled: true, time: '00:00', retain: 2 } })
await runMaintenance()
const plan = (await stores.settings.read()).backupPlan
assert(plan.lastRunAt && plan.lastBackupId && !plan.lastError)
assert.equal(JSON.parse(await readFile(join(dir, 'backups', plan.lastBackupId), 'utf8')).encrypted, true)
await runMaintenance()
assert.equal((await stores.settings.read()).backupPlan.lastBackupId, plan.lastBackupId)
console.log('✓ interrupted jobs recover as actionable failures; scheduled encrypted backup runs once per UTC day')
const chunks = chunkArticle({ id: 'long', title: 'Long', version: 7, sections: [{ id: 's', title: 'Heading', subs: [{ id: 'sub', title: 'Detail', blocks: [{ t: 'p', v: '中文材料。'.repeat(1000) }] }] }] })
assert(chunks.length > 5 && chunks.every((c) => c.tokens <= 420))
assert.equal(verifyReferences({ chunks }, [{ path: '/learn/absent' }], 1).passed, false)
assert.throws(() => validateContent('tracks', { status: 'published', title: 'bad' }), { code: 'INVALID_CONTENT' })
console.log('✓ bounded evidence chunks, invalid references and publish schema')
