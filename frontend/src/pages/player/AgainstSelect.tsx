import type { Schemas } from '../../api/client'
import styles from './Player.module.css'

/** Whose group the whole profile's percentiles come from. */
export function AgainstSelect({
  options,
  value,
  own,
  onChange,
}: {
  options: readonly Schemas['TemplateOut'][]
  value: string | null
  own: string | null
  onChange: (role: string) => void
}) {
  return (
    <label className={styles.against}>
      Ranked against
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        {value === null && <option value="">Choose a position…</option>}
        {options.map((t) => (
          <option key={t.peer_role} value={t.peer_role}>
            {t.peer_role} · {t.label}
            {t.peer_role === own ? ' (his position)' : ''}
          </option>
        ))}
      </select>
    </label>
  )
}
