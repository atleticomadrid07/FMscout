import type { Schemas } from '../../api/client'
import { useStoredBoolean } from '../../lib/useStoredBoolean'
import { sixOrEightText } from '../../viewmodels/sixOrEight'
import styles from './Player.module.css'

/** Why a central midfielder is with the 6s or the 8s (D-018). The measurement can be hidden
 * (remembered per browser), as D-018 asked; the group itself always shows. */
export function SixOrEight({ block }: { block: Schemas['SixOrEightOut'] }) {
  const [showDetail, setShowDetail] = useStoredBoolean('scout.showDepth', true)
  const text = sixOrEightText(block)
  return (
    <section className={styles.card} aria-label="6 or 8">
      <div className={styles.rowBetween}>
        <p className={styles.headline}>
          {text.headline}
          {block.borderline && (
            <span className={styles.flag} title="Within about 1 m of the 14 m cut">
              borderline
            </span>
          )}
        </p>
        {text.detail && (
          <label className={styles.switch}>
            <input
              type="checkbox"
              checked={showDetail}
              onChange={(e) => setShowDetail(e.target.checked)}
            />
            Show depth details
          </label>
        )}
      </div>
      {showDetail && text.detail && <p className={styles.muted}>{text.detail}</p>}
    </section>
  )
}
