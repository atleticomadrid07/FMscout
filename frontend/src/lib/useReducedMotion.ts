import { useSyncExternalStore } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia?.(QUERY)
  media?.addEventListener('change', onChange)
  return () => media?.removeEventListener('change', onChange)
}

const current = () => window.matchMedia?.(QUERY).matches ?? false

/** True when the system asks for less motion: autoplay and count-ups are skipped. Follows the
 * setting live, so turning it on mid-visit stops the rotation. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, current, () => false)
}
