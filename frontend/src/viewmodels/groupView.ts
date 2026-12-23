/** The Groups page's logic (slice 4d-1): which scatters are shown (URL `plots=npxg:xa,…`),
 * the points, medians and labels of one scatter, and how a group value reads. Pure functions:
 * the page reads the URL and fetches, the chart only draws. */
import type { Schemas } from '../api/client'
import {
  displayPercentile,
  formatPer90,
  formatRate,
  type DisplayPct,
  type StatLine,
} from './statLine'
import { appliesToRole, type Metric } from './templateSwaps'

type GroupView = Schemas['GroupViewOut']
type GroupMetric = Schemas['GroupMetricOut']

/** One scatter: the metric on the x axis and the one on the y axis. */
export type Plot = { x: string; y: string }

/** More would make the page a wall of small charts; a user can change the axes instead. */
export const MAX_PLOTS = 4
/** How many of the best players (both axes together) get a name on the chart. */
export const LABELLED_BEST = 5

/** Where a new scatter starts: chance quality (npxG) against chance creation (xA) for outfield
 * players, shot-stopping for keepers. The user changes the axes from there. */
export function defaultPlot(role: string): Plot {
  return role === 'GK' ? { x: 'goals_prevented', y: 'saves' } : { x: 'npxg', y: 'xa' }
}

/** The `plots` parameter's pairs. Malformed ones are skipped: a URL is untrusted input. */
export function parsePlots(text: string | null): Plot[] {
  const plots: Plot[] = []
  for (const pair of (text ?? '').split(',')) {
    const [x, y, ...extra] = pair.split(':').map((part) => part.trim())
    if (x && y && extra.length === 0) plots.push({ x, y })
  }
  return plots
}

/** The `plots` parameter's value, or null to leave it out (the single default scatter). */
export function formatPlots(plots: readonly Plot[], role: string): string | null {
  const only = plots.length === 1 ? plots[0] : undefined
  const fallback = defaultPlot(role)
  if (plots.length === 0 || (only && only.x === fallback.x && only.y === fallback.y)) return null
  return plots.map((p) => `${p.x}:${p.y}`).join(',')
}

/** The scatters that work for this position, at most MAX_PLOTS; the default one if none do.
 * Dropped: an unknown metric, one the position doesn't have, the same metric on both axes,
 * and a pair already shown. One bad code would otherwise fail the request. */
export function validPlots(
  plots: readonly Plot[],
  role: string,
  metrics: ReadonlyMap<string, Pick<Metric, 'applies_to'>>,
): Plot[] {
  const fits = (code: string) => {
    const metric = metrics.get(code)
    return metric !== undefined && appliesToRole(metric, role)
  }
  const valid: Plot[] = []
  for (const plot of plots) {
    const seen = valid.some((p) => p.x === plot.x && p.y === plot.y)
    if (plot.x !== plot.y && fits(plot.x) && fits(plot.y) && !seen) valid.push(plot)
    if (valid.length === MAX_PLOTS) break
  }
  return valid.length > 0 ? valid : [defaultPlot(role)]
}

/** The scatter "Add scatter" makes: the next pair of the position's template stats not shown
 * yet (so each new one shows something different), else the default. */
export function nextPlot(plots: readonly Plot[], templateCodes: readonly string[], role: string) {
  const shown = (p: Plot) => plots.some((q) => q.x === p.x && q.y === p.y)
  for (let i = 0; i + 1 < templateCodes.length; i += 2) {
    const plot = { x: templateCodes[i]!, y: templateCodes[i + 1]! }
    if (!shown(plot)) return plot
  }
  return defaultPlot(role)
}

/** A value as it reads in a table cell or tooltip: rates in their own scale, per 90s with
 * two decimals (distances in whole metres). Null is "—", never 0. */
export function formatGroupValue(
  value: number | null,
  metric: Pick<GroupMetric, 'basis' | 'rate_scale'>,
  kind: string | undefined,
): string {
  return metric.basis === 'rate'
    ? formatRate(value, metric.rate_scale)
    : formatPer90(value, kind ?? 'count')
}

/** A value in the axis's units: a 0–1 share becomes a percent, everything else is as is. */
export function axisValue(value: number, metric: Pick<GroupMetric, 'rate_scale'>): number {
  return metric.rate_scale === 'share' ? value * 100 : value
}

/** The unit after an axis tick ("%", " m" or nothing). */
export function axisUnit(
  metric: Pick<GroupMetric, 'basis' | 'rate_scale'>,
  kind: string | undefined,
): string {
  if (metric.rate_scale === 'share' || metric.rate_scale === 'percent') return '%'
  if (metric.rate_scale === 'metres' || (metric.basis === 'per90' && kind === 'distance')) {
    return ' m'
  }
  return ''
}

/** A percentile oriented so higher is better (a lower-is-better stat is flipped). */
function better(pct: number, direction: GroupMetric['direction']): number {
  return direction === 'lower' ? 100 - pct : pct
}

export type ScatterPoint = {
  id: string
  name: string
  team: string
  minutes: number
  /** In the axis's units (axisValue). */
  x: number
  y: number
  /** Raw values, for the tooltip's text. */
  rawX: number
  rawY: number
  /** Percentiles, flipped where lower is better (higher = better on both); null only for the
   * viewed player when he has none (e.g. under the group's minutes). */
  xPct: number | null
  yPct: number | null
  labelled: boolean
  /** The player whose profile this is. */
  focus: boolean
  /** He isn't one of the group's members (another position, or too few minutes). */
  outside: boolean
}

/** The player a profile scatter or strip is about: his stat lines from /stats, ranked the way
 * the rest of the profile is (his own group, or `against`). */
export type FocusPlayer = {
  id: string
  name: string
  team: string
  minutes: number
  lines: ReadonlyMap<string, StatLine>
}

export type Scatter = {
  x: GroupMetric
  y: GroupMetric
  /** Members first, the viewed player (if drawn) last, so he's drawn on top. */
  points: ScatterPoint[]
  /** Members not drawn: no percentile on an axis (no data, or too few attempts). */
  leftOut: number
  medianX: number | null
  medianY: number | null
  /** Why the viewed player isn't on the chart (no value on a stat), if he isn't. */
  focusMissing: string | null
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

/** A stat line's value in the /groups sense: the rate for rates, else per 90. */
export function lineValue(line: StatLine): number | null {
  return line.basis === 'rate' ? line.rate : line.per90
}

/** One scatter from a /groups response. A member is drawn only when he has a percentile on
 * both stats: a rate on two attempts (1 of 1 = 100%) would otherwise sit far from the pack
 * and pull the eye. Medians are of the drawn members. The best LABELLED_BEST on both stats
 * together, and the best on each, get their names on the chart.
 *
 * With `focus` (a profile), the viewed player is drawn from his own stat lines, always named,
 * whenever he has a value on both stats (his percentile can be missing). If he isn't a member
 * he's marked `outside` and kept out of the medians: compared with the group, never added. */
export function scatterOf(view: GroupView, plot: Plot, focus?: FocusPlayer): Scatter | undefined {
  const x = view.metrics.find((m) => m.metric === plot.x)
  const y = view.metrics.find((m) => m.metric === plot.y)
  if (!x || !y) return undefined
  const members: ScatterPoint[] = []
  for (const player of view.players) {
    const vx = player.values[x.metric]
    const vy = player.values[y.metric]
    if (vx?.value == null || vy?.value == null || vx.pct === null || vy.pct === null) continue
    members.push({
      id: player.id,
      name: player.name,
      team: player.team,
      minutes: player.minutes,
      x: axisValue(vx.value, x),
      y: axisValue(vy.value, y),
      rawX: vx.value,
      rawY: vy.value,
      xPct: better(vx.pct, x.direction),
      yPct: better(vy.pct, y.direction),
      labelled: false,
      focus: false,
      outside: false,
    })
  }
  // The medians are the group's, him included if he's in it; the names go to the others.
  const medianX = median(members.map((p) => p.x))
  const medianY = median(members.map((p) => p.y))
  const others = members.filter((p) => p.id !== focus?.id)
  const score = (p: ScatterPoint) => (p.xPct ?? 0) + (p.yPct ?? 0)
  const labelled = new Set(
    [...others]
      .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))
      .slice(0, LABELLED_BEST)
      .map((p) => p.id),
  )
  for (const key of ['xPct', 'yPct'] as const) {
    const best = others.reduce<ScatterPoint | undefined>(
      (top, p) => (top === undefined || (p[key] ?? 0) > (top[key] ?? 0) ? p : top),
      undefined,
    )
    if (best) labelled.add(best.id)
  }
  const points = others.map((p) => ({ ...p, labelled: labelled.has(p.id) }))

  let focusMissing: string | null = null
  if (focus) {
    const lx = focus.lines.get(x.metric)
    const ly = focus.lines.get(y.metric)
    const rawX = lx ? lineValue(lx) : null
    const rawY = ly ? lineValue(ly) : null
    if (rawX === null || rawY === null) {
      const without = rawX === null ? x.label : y.label
      focusMissing = `${focus.name} isn’t on it: no ${without} value`
    } else {
      points.push({
        id: focus.id,
        name: focus.name,
        team: focus.team,
        minutes: focus.minutes,
        x: axisValue(rawX, x),
        y: axisValue(rawY, y),
        rawX,
        rawY,
        xPct: lx?.pct == null ? null : better(lx.pct, x.direction),
        yPct: ly?.pct == null ? null : better(ly.pct, y.direction),
        labelled: true,
        focus: true,
        outside: !view.players.some((p) => p.id === focus.id),
      })
    }
  }
  return {
    x,
    y,
    points,
    leftOut: view.players.filter((p) => p.id !== focus?.id).length - others.length,
    medianX,
    medianY,
    focusMissing,
  }
}

/** One row of a distribution strip: where every ranked member sits on one stat, and him. */
export type StripDot = { id: string; name: string; team: string; value: number; pos: number }
export type StripRow = {
  metric: GroupMetric
  /** Members with a percentile on it (him excluded), `pos` 0–1 from worst to best. */
  dots: StripDot[]
  focus: { value: number; pos: number; pct: DisplayPct | null; outside: boolean } | null
  /** His line's reason when he has no value or no percentile. */
  focusReason: string | null
  /** The values at the left (worst) and right (best) ends; null when nobody has one. */
  worst: number | null
  best: number | null
}

/** Distribution strips for a profile's Charts tab: per stat, every member who's ranked on it
 * and the viewed player, placed between the lowest and highest value so gaps between players
 * show (percentiles alone spread everyone evenly). Better is always to the right. */
export function stripsOf(view: GroupView, focus: FocusPlayer): StripRow[] {
  return view.metrics.map((metric) => {
    const line = focus.lines.get(metric.metric)
    const own = line ? lineValue(line) : null
    const members = view.players.flatMap((p) => {
      const v = p.values[metric.metric]
      return p.id !== focus.id && v?.value != null && v.pct !== null
        ? [{ id: p.id, name: p.name, team: p.team, value: v.value }]
        : []
    })
    const values = [...members.map((m) => m.value), ...(own === null ? [] : [own])]
    const low = Math.min(...values)
    const high = Math.max(...values)
    const pos = (value: number) => {
      const share = high > low ? (value - low) / (high - low) : 0.5
      return metric.direction === 'lower' ? 1 - share : share
    }
    return {
      metric,
      dots: members.map((m) => ({ ...m, pos: pos(m.value) })),
      focus:
        own === null
          ? null
          : {
              value: own,
              pos: pos(own),
              pct: line ? displayPercentile(line) : null,
              outside: !view.players.some((p) => p.id === focus.id),
            },
      focusReason: own === null || line?.pct == null ? (line?.reason ?? 'no data') : null,
      worst: values.length === 0 ? null : metric.direction === 'lower' ? high : low,
      best: values.length === 0 ? null : metric.direction === 'lower' ? low : high,
    }
  })
}
