import { useState, type FormEvent } from 'react'

import styles from './Player.module.css'

export const MIN_THRESHOLD = 90 // the API's floor (D-020, user: one full match)

/** Rank in a group with a different minimum minutes; computed on the fly by the API. */
export function ThresholdControl({
  current,
  stored,
  onChange,
}: {
  current: number
  stored: number | null
  onChange: (minutes: number | null) => void
}) {
  const [text, setText] = useState(String(current))
  const [problem, setProblem] = useState<string | null>(null)

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = Number(text)
    if (!Number.isInteger(value) || value < MIN_THRESHOLD) {
      setProblem(`At least ${MIN_THRESHOLD} minutes (one full match).`)
      return
    }
    setProblem(null)
    onChange(value === stored ? null : value)
  }

  return (
    <form className={styles.threshold} onSubmit={submit} noValidate>
      <label>
        Minimum minutes for the group
        <input
          type="number"
          inputMode="numeric"
          min={MIN_THRESHOLD}
          step={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={problem !== null}
          aria-describedby={problem ? 'threshold-problem' : undefined}
        />
      </label>
      <button type="submit">Apply</button>
      {stored !== null && current !== stored && (
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => {
            setText(String(stored))
            setProblem(null)
            onChange(null)
          }}
        >
          Reset to {stored}
        </button>
      )}
      {problem && (
        <span id="threshold-problem" role="alert" className={styles.problem}>
          {problem}
        </span>
      )}
    </form>
  )
}
