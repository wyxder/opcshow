import { useSyncExternalStore } from 'react'
export type ContentState = { version: number; loading: boolean; stale: boolean; error: string; updatedAt: string | null }
let state: ContentState = { version: 0, loading: false, stale: false, error: '', updatedAt: null }
const listeners = new Set<() => void>()
export function updateContentState(patch: Partial<ContentState>) {
  state = { ...state, ...patch, version: state.version + 1 }
  listeners.forEach((fn) => fn())
}
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export const useContentState = () => useSyncExternalStore(subscribe, () => state, () => state)
