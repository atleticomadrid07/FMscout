import { useCallback, useState } from 'react'

/** A boolean remembered in browser storage (falls back to `initial` when storage is off). */
export function useStoredBoolean(
  key: string,
  initial: boolean,
): [boolean, (next: boolean) => void] {
  const [value, setValue] = useState<boolean>(() => {
    try {
      const stored = window.localStorage.getItem(key)
      return stored === null ? initial : stored === 'true'
    } catch {
      return initial
    }
  })
  const set = useCallback(
    (next: boolean) => {
      setValue(next)
      try {
        window.localStorage.setItem(key, String(next))
      } catch {
        // not remembered; still works for this visit
      }
    },
    [key],
  )
  return [value, set]
}
