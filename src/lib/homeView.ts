/**
 * 首页首屏视图：3D 房间（iframe 原样加载 3D home 成品）或文字版 Hero。
 *
 * 顶栏切换按钮与首页主体需要共享同一份状态，这里用「模块级缓存 + 订阅」
 * 走 useSyncExternalStore，避免为一个小开关引入全局 store；选择结果落
 * localStorage，下次访问保持。
 */
import { readStored, STORAGE_KEYS, writeStored } from '@/lib/storage'

export type HomeView = 'scene' | 'text'

type StoredHomeView = { view: HomeView }

const DEFAULT_VIEW: HomeView = 'scene'

const isStoredHomeView = (v: unknown): v is StoredHomeView =>
    !!v && typeof v === 'object' && ((v as StoredHomeView).view === 'scene' || (v as StoredHomeView).view === 'text')

let cached: HomeView | null = null
const listeners = new Set<() => void>()

export function getHomeView(): HomeView {
    if (cached === null) {
        cached = readStored(STORAGE_KEYS.homeView, { view: DEFAULT_VIEW }, isStoredHomeView).view
    }
    return cached
}

export function setHomeView(view: HomeView) {
    if (view === getHomeView()) return
    cached = view
    writeStored(STORAGE_KEYS.homeView, { view })
    for (const listener of listeners) listener()
}

export function toggleHomeView(): HomeView {
    const next: HomeView = getHomeView() === 'scene' ? 'text' : 'scene'
    setHomeView(next)
    return next
}

export function subscribeHomeView(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}