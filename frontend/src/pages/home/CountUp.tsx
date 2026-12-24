import { useEffect, useState } from 'react'

import { useReducedMotion } from '../../lib/useReducedMotion'
import { countUpValue } from '../../viewmodels/homeSpotlight'

const COUNT_MS = 1200

/** A number that counts up once on load; the final value straight away with reduced motion.
 * The real value is always in the accessible text, so a screen reader never reads a midpoint. */
export function CountUp({ value }: { value: number }) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(0)

  useEffect(() => {
    if (reduced) return
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = (now - start) / COUNT_MS
      setShown(countUpValue(value, t))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, reduced])

  return (
    <>
      <span aria-hidden="true">{(reduced ? value : shown).toLocaleString('en-GB')}</span>
      <span className="visually-hidden">{value.toLocaleString('en-GB')}</span>
    </>
  )
}
