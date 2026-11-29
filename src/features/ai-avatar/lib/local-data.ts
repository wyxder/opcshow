const database = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('wyx-avatar', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('records')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
export async function loadLocal<T>(key: string): Promise<T | null> {
  const db = await database()
  try {
    const value = await new Promise<T | undefined>((resolve, reject) => {
      const req = db.transaction('records').objectStore('records').get(key)
      req.onsuccess = () => resolve(req.result?.value)
      req.onerror = () => reject(req.error)
    })
    if (value !== undefined) return value
    const legacy = localStorage.getItem(key)
    if (!legacy) return null
    const parsed = JSON.parse(legacy) as T
    await saveLocal(key, parsed)
    localStorage.removeItem(key)
    return parsed
  } finally { db.close() }
}
export async function saveLocal(key: string, value: unknown) {
  if (new Blob([JSON.stringify(value)]).size > 16 * 1024 * 1024) throw new Error('本机数据超过 16 MB，请先导出并删除旧对话')
  const db = await database()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('records', 'readwrite')
      tx.objectStore('records').put({ schemaVersion: 1, value, updatedAt: Date.now() }, key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

export async function saveLocalBatch(records: Record<string, unknown>) {
  for (const value of Object.values(records)) if (new Blob([JSON.stringify(value)]).size > 16 * 1024 * 1024) throw new Error('单类数据超过 16 MB')
  const db = await database()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('records', 'readwrite')
      for (const [key, value] of Object.entries(records)) tx.objectStore('records').put({ schemaVersion: 1, value, updatedAt: Date.now() }, key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}
