/** How one stat line reads on screen. Pure functions (tested): the page and the charts share
 * them, so a number never shows differently in two places. */
import type { Schemas } from '../api/client'

export type StatLine = Schemas['StatLineOut']
export type StatView = 'per90' | 'totals'

const DASH = '—'

function fixed(value: number, digits: number): string {
  return value.toLocaleString('en-GB', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

function whole(value: number): string {
  return Math.round(value).toLocaleString('en-GB')
}

/** A rate in its own scale: a success rate is a 0–1 share (shown as %), an averaged keeper
 * rate is already a percent or metres (D-020). */
export function formatRate(rate: number | null, scale: StatLine['rate_scale']): string {
  if (rate === null) return DASH
  if (scale === 'share') return `${fixed(rate * 100, 1)}%`
  if (scale === 'percent') return `${fixed(rate, 1)}%`
  if (scale === 'metres') return `${fixed(rate, 1)} m`
  return fixed(rate, 2)
}

/** A per-90 value: distances in whole metres, everything else with two decimals. */
export function formatPer90(value: number | null, kind: string): string {
  if (value === null) return DASH
  if (kind === 'distance') return `${whole(value)} m`
  return fixed(value, 2)
}

function perNinety(line: StatLine): string {
  return formatPer90(line.per90, line.kind)
}

function total(line: StatLine): string {
  if (line.basis === 'rate') {
    // A success rate as successes / attempts; an averaged rate has no total, only its rate.
    if (line.total === null) return formatRate(line.rate, line.rate_scale)
    return `${whole(line.total)} / ${line.attempts === null ? DASH : whole(line.attempts)}`
  }
  if (line.total === null) return DASH
  if (line.kind === 'distance') return `${whole(line.total)} m`
  if (line.kind === 'model') return fixed(line.total, 2)
  return whole(line.total)
}

/** The main number for the chosen view. Rates are the same in both views (a rate has no
 * "per 90"); the totals view adds successes / attempts. */
export function formatValue(line: StatLine, view: StatView): string {
  if (view === 'totals') return total(line)
  return line.basis === 'rate' ? formatRate(line.rate, line.rate_scale) : perNinety(line)
}

/** What a percentile bar shows. Stored percentiles are raw (low value = low percentile); a
 * lower-is-better metric is flipped so a longer bar is always better, and a style metric
 * (direction "none") is drawn neutral. */
export type DisplayPct = { value: number; flipped: boolean; neutral: boolean }

export function displayPercentile(line: Pick<StatLine, 'pct' | 'direction'>): DisplayPct | null {
  if (line.pct === null) return null
  const flipped = line.direction === 'lower'
  return {
    value: flipped ? 100 - line.pct : line.pct,
    flipped,
    neutral: line.direction === 'none',
  }
}

/** Lines grouped by display category, in page order (from /metrics: category, display_order).
 * Lines for metrics /metrics doesn't know (shouldn't happen) go last under "Other". */
export function groupByCategory<T extends { metric: string }>(
  lines: readonly T[],
  metrics: readonly Pick<Schemas['MetricOut'], 'code' | 'category' | 'display_order'>[],
): { category: string; lines: T[] }[] {
  const info = new Map(metrics.map((m) => [m.code, m]))
  const sorted = [...lines].sort(
    (a, b) =>
      (info.get(a.metric)?.display_order ?? Infinity) -
      (info.get(b.metric)?.display_order ?? Infinity),
  )
  const groups = new Map<string, T[]>()
  for (const line of sorted) {
    const category = info.get(line.metric)?.category ?? 'Other'
    const list = groups.get(category) ?? []
    list.push(line)
    groups.set(category, list)
  }
  return [...groups].map(([category, grouped]) => ({ category, lines: grouped }))
}
