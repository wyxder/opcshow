import { useEffect, useRef } from 'react'
import { useFocusTrap, useScrollLock } from '@/lib/a11y'

export function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useFocusTrap(open, ref)
  useScrollLock(open)
  useEffect(() => {
    if (!open) return
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); close.current() } }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [open])
  return { ref, role: 'dialog' as const, 'aria-modal': true as const, tabIndex: -1, 'data-avatar-dialog': true }
}
