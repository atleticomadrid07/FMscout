/** The Compare page's charts (slice 4e-2, D-026): a Radar / Bars switch above the table.
 * Radar: one layered polygon for up to LAYERED_MAX players (one colour each), small multiples
 * for more (one radar per player). Bars: per stat, one percentile bar per player. Both read
 * the same rows as the table (compareRows), so a number never differs between them. Pure. */
import type { CompareRow, ComparePlayer } from './compareView'

/** Three player colours exist (--series-1..3); more players get one radar each. */
export const LAYERED_MAX = 3

export type CompareChart = 'radar' | 'bars'

/** The `chart` parameter: anything but "bars" is the default radar. */
export function parseChart(text: string | null): CompareChart {
  return text === 'bars' ? 'bars' : 'radar'
}

/** A radar can't leave a gap (a missing value would be drawn at 0, D-021), and every player
 * shares the axes, so a stat is drawn only when every player has a percentile on it; the
 * rest are listed under the chart (the table and the bars still show them). */
export function radarRows(rows: readonly CompareRow[]): {
  drawn: CompareRow[]
  missing: CompareRow[]
} {
  const drawn: CompareRow[] = []
  const missing: CompareRow[] = []
  for (const row of rows) (row.cells.every((c) => c.pct !== null) ? drawn : missing).push(row)
  // ECharts lays radar axes out anticlockwise; reorder so the polygon reads clockwise from the
  // top in the table's order, as the profile's polygon does.
  return { drawn: drawn.length > 1 ? [drawn[0]!, ...drawn.slice(1).reverse()] : drawn, missing }
}

type Named = Pick<ComparePlayer, 'name' | 'team' | 'outside_group' | 'group'>

/** Each player's name, in order; a repeated name gets his team (ECharts merges series that
 * share a name, and two "Gus Ten"s are unreadable anyway). */
export function displayNames(players: readonly Named[]): string[] {
  const count = new Map<string, number>()
  for (const p of players) count.set(p.name, (count.get(p.name) ?? 0) + 1)
  return players.map((p) =>
    (count.get(p.name) ?? 0) > 1 && p.team ? `${p.name} · ${p.team}` : p.name,
  )
}

/** The names on a chart's series and legend: an outsider says so on the chart itself (D-020),
 * not only in a tooltip. */
export function seriesNames(players: readonly Named[]): string[] {
  const names = displayNames(players)
  return players.map((p, i) =>
    p.outside_group && p.group ? `${names[i]} (outside ${p.group.role})` : (names[i] ?? p.name),
  )
}

export type BarCell = {
  name: string
  /** Display percentile 0–100, or null: no bar, the reason instead (never a 0-length bar). */
  pct: number | null
  rank: string
  value: string
  reason: string | null
  outside: boolean
  /** Which player colour (0-based), or null with more players than colours. */
  colour: number | null
}

export type BarRow = {
  metric: string
  label: string
  flipped: boolean
  section: string
  bars: BarCell[]
}

/** Every stat (gaps included, unlike the radar), with one bar per player in the column order. */
export function barRows(rows: readonly CompareRow[], players: readonly ComparePlayer[]): BarRow[] {
  const coloured = players.length <= LAYERED_MAX
  const names = displayNames(players)
  return rows.map((row) => ({
    metric: row.metric.metric,
    label: row.metric.label,
    flipped: row.metric.direction === 'lower',
    section: row.section,
    bars: row.cells.map((cell, i) => {
      const player = players[i]
      return {
        name: names[i] ?? '',
        pct: cell.pct,
        rank: cell.rank,
        value: cell.value,
        reason: cell.pct === null ? (cell.reason ?? 'not ranked') : null,
        outside: player?.outside_group ?? false,
        colour: coloured ? i : null,
      }
    }),
  }))
}
