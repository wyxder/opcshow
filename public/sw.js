/**
 * WYX.SPACE Service Worker（fx1 F-13）。
 *
 * 目标：断网仍能打开壳与访问过的页面；后台接口优先走网络，不返回假数据。
 * 策略：
 *   · app shell（/、offline.html 等）→ 安装期预缓存
 *   · 导航请求 → network-first，失败回落 URL 缓存 → 壳 → offline.html
 *   · /assets、/files、/og 等静态资源 → stale-while-revalidate
 *   · /api → network-first，离线时明确返回 503 + OFFLINE，不伪造成功
 * 更新：新 SW 不自动 skipWaiting，等页面上的「新版本可用」提示确认后切换。
 */
const VERSION = 'wyx-v5'
const SHELL_CACHE = `${VERSION}-shell`
const RUNTIME_CACHE = `${VERSION}-runtime`
const API_CACHE = `${VERSION}-api`
const KEEP = [SHELL_CACHE, RUNTIME_CACHE]

const SHELL = ['/', '/offline.html', '/image/logo-192.png', '/site.webmanifest', '/og-cover.png', '/theme-boot.js']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      // 单个资源缺失不应让整次安装失败
      .then((cache) => Promise.all(SHELL.map((url) => cache.add(url).catch(() => null)))),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !KEEP.includes(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
  if (event.data === 'CLEAR_PRIVATE_CACHE') event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.endsWith('-api')).map((key) => caches.delete(key)))))
})

/**
 * 写入缓存。调用方必须传入已经 clone 过的 Response：
 * clone 只能在 fetch 返回后、页面读取 body 之前同步完成，
 * 否则 await caches.open() 之后 body 已被消费，clone 会抛
 * "Response body is already used"（线上 3D 页面卡 0% 的伴随报错）。
 */
async function put(cacheName, request, response) {
  if (!response || !response.ok || /no-store|private/i.test(response.headers.get('Cache-Control') || '')) return
  try {
    const cache = await caches.open(cacheName)
    await cache.put(request, response)
    const keys = await cache.keys()
    await Promise.all(keys.slice(0, Math.max(0, keys.length - 100)).map((key) => cache.delete(key)))
  } catch {
    /* 不可缓存响应 / 配额不足：忽略，不影响页面 */
  }
}

/** 网络优先：成功写入缓存；失败回落缓存；都没有时给 fallback */
async function networkFirst(request, cacheName, fallback) {
  try {
    const response = await fetch(request)
    void put(cacheName, request, response.clone())
    return response
  } catch {
    const cached = await caches.match(request)
    if (cached) return cached
    if (typeof fallback === 'function') return fallback()
    return fallback
  }
}

/** 先给缓存再更新：下次访问拿到新版本 */
async function staleWhileRevalidate(request, cacheName) {
  const cached = await caches.match(request)
  const network = fetch(request)
    .then((response) => {
      void put(cacheName, request, response.clone())
      return response
    })
    .catch(() => null)
  return cached || (await network) || Response.error()
}

function offlineApiResponse() {
  return new Response(JSON.stringify({ code: 'OFFLINE', message: '当前处于离线状态，接口暂不可用' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

async function handleNavigate(request) {
  try {
    const response = await fetch(request)
    void put(RUNTIME_CACHE, request, response.clone())
    return response
  } catch {
    const cached = await caches.match(request)
    if (cached) return cached
    const shell = await caches.match('/')
    if (shell) return shell
    return (await caches.match('/offline.html')) || Response.error()
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request, { cache: 'no-store' }).catch(offlineApiResponse))
    return
  }

  // 3D 房间是单文件 HTML + 大体积 three 资源：直连网络，避免旧缓存把坏版本长期留在本地。
  // 文档本身绕开 HTTP 缓存（no-store），vendor 资源仍走浏览器缓存，兼顾「必定拿到新 HTML」与流量。
  // 离线时回落已有缓存，保证断网可看，但不写新缓存。
  if (url.pathname.startsWith('/room-3d/')) {
    const isDoc = url.pathname.endsWith('/') || url.pathname.endsWith('.html')
    event.respondWith(
      fetch(request, isDoc ? { cache: 'no-store' } : undefined).catch(
        async () => (await caches.match(request)) || Response.error(),
      ),
    )
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigate(request))
    return
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/files/') || url.pathname.startsWith('/og/')) {
    event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE))
    return
  }

  event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE))
})
