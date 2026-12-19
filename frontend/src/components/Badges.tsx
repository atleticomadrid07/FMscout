import type { Schemas } from '../api/client'
import styles from './Badges.module.css'

export function ModelBadge() {
  return (
    <span
      className={styles.badge}
      title="Model output (an estimate from PitchAPI's model), not a counted event"
    >
      model
    </span>
  )
}

export function OutcomeBadge() {
  return (
    <span
      className={styles.badge}
      title="An outcome: needs a goal or a penalty, so it varies more than the play behind it"
    >
      outcome
    </span>
  )
}

export function DirectionMark({ direction }: { direction: 'higher' | 'lower' | 'none' }) {
  if (direction === 'lower') {
    return (
      <span
        className={styles.mark}
        title="Lower is better: the percentile bar is flipped so longer is better"
      >
        ↓
      </span>
    )
  }
  if (direction === 'none') {
    return (
      <span className={styles.mark} title="Style metric: neither good nor bad, so the bar is grey">
        ~
      </span>
    )
  }
  return null
}

/** "W · 65 players ≥ 855 min", with the small-sample and custom-threshold flags. */
export function GroupBadge({ group }: { group: Schemas['GroupOut'] }) {
  return (
    <span className={styles.group}>
      <strong>{group.role}</strong> · {group.size} players with ≥ {group.min_minutes} min
      {group.small_sample && (
        <span
          className={styles.warn}
          title="Under 20 players: percentiles move a lot with one player"
        >
          ⚠ small sample
        </span>
      )}
      {!group.stored && (
        <span
          className={styles.custom}
          title="Computed on the fly for this threshold; nothing is saved"
        >
          custom threshold
        </span>
      )}
    </span>
  )
}
