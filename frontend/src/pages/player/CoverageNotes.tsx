import type { Schemas } from '../../api/client'
import statusStyles from '../../components/Status.module.css'

/** Gaps in his data, said plainly instead of leaving blanks (project rule: surface coverage). */
export function CoverageNotes({
  player,
  ranked,
}: {
  player: Schemas['PlayerOut']
  /** Ranked against another position, so his own group not ranking him doesn't matter. */
  ranked: boolean
}) {
  const { matches, without_advanced, without_heatmap } = player.coverage
  const notes: string[] = []
  if (player.not_ranked_reason && !ranked) {
    notes.push(`No percentiles: ${player.not_ranked_reason}.`)
  }
  if (without_advanced > 0) {
    notes.push(
      `${without_advanced} of his ${matches} matches have no advanced analytics (xT, VAEP, SCA, progressive actions…): those stats cover fewer minutes.`,
    )
  }
  if (without_heatmap > 0 && player.six_or_eight) {
    notes.push(
      `${without_heatmap} of his ${matches} matches have no heatmap (used for the 6/8 split).`,
    )
  }
  if (notes.length === 0) return null
  return (
    <div className={`${statusStyles.banner} ${statusStyles.warn}`} role="note">
      {notes.map((n) => (
        <p key={n} style={{ margin: 0 }}>
          {n}
        </p>
      ))}
    </div>
  )
}
