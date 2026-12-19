/** A player's template as chart items: one per metric, in template order, with its section,
 * display percentile (flipped if lower is better) and the text for labels and tooltips. */
import { ordinal } from '../lib/ordinal'
import { displayPercentile, formatValue, type DisplayPct, type StatLine } from './statLine'

export type ProfileItem = {
  metric: string
  label: string
  section: string
  sectionIndex: number
  pct: DisplayPct | null
  pctText: string // "88th", or "—"
  valueText: string // per 90 or rate, as in the stat table
  rankedAmong: number | null
  reason: string | null
  model: boolean
}

export function profileItems(
  sections: readonly { name: string; rows: readonly StatLine[] }[],
): ProfileItem[] {
  return sections.flatMap((section, sectionIndex) =>
    section.rows.map((row) => {
      const pct = displayPercentile(row)
      return {
        metric: row.metric,
        label: row.label,
        section: section.name,
        sectionIndex,
        pct,
        pctText: pct ? ordinal(Math.round(pct.value)) : '—',
        valueText: formatValue(row, 'per90'),
        rankedAmong: row.ranked_among,
        reason: row.pct === null ? (row.reason ?? 'not ranked') : null,
        model: row.model,
      }
    }),
  )
}

/** The label under a wedge or radar axis: name (+ ↓ when flipped) and percentile. */
export function axisLabel(item: ProfileItem): string {
  return `${item.label}${item.pct?.flipped ? ' ↓' : ''}\n${item.pctText}`
}

/** Tooltip lines (plain text; the chart escapes and joins them). */
export function tooltipLines(item: ProfileItem): string[] {
  const lines = [
    `${item.label}${item.model ? ' (model)' : ''}`,
    `${item.valueText} · ${item.section}`,
  ]
  if (item.pct) {
    lines.push(
      `${item.pctText} percentile${item.rankedAmong ? ` of ${item.rankedAmong} ranked` : ''}`,
    )
    if (item.pct.flipped) lines.push('Lower is better: shown flipped')
    if (item.pct.neutral) lines.push('Style stat: neither good nor bad')
  } else {
    lines.push(`No percentile: ${item.reason}`)
  }
  return lines
}
