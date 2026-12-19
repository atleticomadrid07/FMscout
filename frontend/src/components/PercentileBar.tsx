import type { DisplayPct } from '../viewmodels/statLine'
import styles from './PercentileBar.module.css'

/** A 0–100 bar with a tick at the median (50). Length is the (display) percentile; one hue,
 * grey for style metrics. The number beside it is the accessible value. */
export function PercentileBar({ pct }: { pct: DisplayPct }) {
  return (
    <span className={styles.track} aria-hidden="true">
      <span
        className={pct.neutral ? `${styles.fill} ${styles.neutral}` : styles.fill}
        style={{ width: `${Math.max(pct.value, 1.5)}%` }}
      />
      <span className={styles.median} />
    </span>
  )
}
