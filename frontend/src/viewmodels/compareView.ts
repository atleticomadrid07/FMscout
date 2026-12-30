/** The Compare page (slice 4e-1, D-026): 2–6 players side by side on one template's stats.
 * URL: `players=p_1,p_2` (in the order added; the first sets the default template), `tpl`
 * (a template id or role, as on the profile), `swap`, `against` (rank everyone against one
 * position; default each in his own) and `min`. Pure functions: the page reads and fetches. */
import type { Schemas } from '../api/client'
import { ordinal } from '../lib/ordinal'
import { formatGroupValue } from './groupView'
import { displayPercentile } from './statLine'
import type { Metric, Slot } from './templateSwaps'

export type CompareView = Schemas['CompareOut']
export type ComparePlayer = Schemas['ComparePlayerOut']
export type CompareMetric = Schemas['CompareMetricOut']
type Template = Schemas['TemplateOut']

export const MIN_PLAYERS = 2 // the API's limits
export const MAX_PLAYERS = 6

/** Player ids are PitchAPI-style codes (`p_ABC12`); anything else in the URL is dropped. */
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

/** The `players` parameter: valid ids, each once, at most MAX_PLAYERS. A URL is untrusted. */
export function parsePlayers(text: string | null): string[] {
  const ids: string[] = []
  for (const part of (text ?? '').split(',')) {
    const id = part.trim()
    if (ID_PATTERN.test(id) && !ids.includes(id) && ids.length < MAX_PLAYERS) ids.push(id)
  }
  return ids
}

/** The `players` value, or null to leave it out of the URL. */
export function formatPlayers(ids: readonly string[]): string | null {
  return ids.length === 0 ? null : ids.join(',')
}

/** Added at the end; no change if he's there already or the list is full. */
export function withPlayer(ids: readonly string[], id: string): string[] {
  return ids.includes(id) || ids.length >= MAX_PLAYERS ? [...ids] : [...ids, id]
}

export function withoutPlayer(ids: readonly string[], id: string): string[] {
  return ids.filter((other) => other !== id)
}

/** `tpl` if it names a template (id or role), else the first player's position's; undefined
 * when neither works (the first player has no position): the page asks for one. */
export function compareTemplate(
  templates: readonly Template[],
  tpl: string | null,
  firstRole: string | null | undefined,
): Template | undefined {
  return (
    templates.find((t) => t.id === tpl || t.peer_role === tpl) ??
    templates.find((t) => t.peer_role === firstRole)
  )
}

export type CompareCell = {
  value: string
  /** The display percentile (flipped where lower is better), or null: not ranked. */
  pct: number | null
  rank: string
  /** Why there's no value or percentile (the API's reason). */
  reason: string | null
  /** The best value in the row (ties all marked); never for a style stat or a lone value. */
  best: boolean
}

export type CompareRow = { section: string; metric: CompareMetric; cells: CompareCell[] }

/** One row per stat, in the template's order with its sections; one cell per player, in the
 * response's order. Values are compared on the raw number (per 90 or rate), which means the
 * same thing for everyone; percentiles may come from different groups. */
export function compareRows(
  view: CompareView,
  slots: readonly Slot[],
  metrics: ReadonlyMap<string, Metric>,
): CompareRow[] {
  const section = new Map(slots.map((s) => [s.shown, s.section]))
  return view.metrics.map((metric) => {
    const raw = view.players.map((p) => p.values[metric.metric]?.value ?? null)
    const best = bestValues(raw, metric.direction)
    return {
      section: section.get(metric.metric) ?? '',
      metric,
      cells: view.players.map((player, i) => {
        const cell = player.values[metric.metric]
        const pct = cell ? displayPercentile({ pct: cell.pct, direction: metric.direction }) : null
        return {
          value: formatGroupValue(cell?.value ?? null, metric, metrics.get(metric.metric)?.kind),
          pct: pct?.value ?? null,
          rank: pct ? ordinal(Math.round(pct.value)) : '—',
          reason: cell?.reason ?? (cell ? null : 'no data'),
          best: best[i] ?? false,
        }
      }),
    }
  })
}

/** Which values are the row's best. Nothing is marked for a stat that's neither good nor bad,
 * with fewer than two values, or when they're all equal (no one stands out). */
export function bestValues(
  values: readonly (number | null)[],
  direction: CompareMetric['direction'],
): boolean[] {
  const known = values.filter((v): v is number => v !== null)
  if (direction === 'none' || known.length < 2) return values.map(() => false)
  const top = direction === 'lower' ? Math.min(...known) : Math.max(...known)
  if (known.every((v) => v === top)) return values.map(() => false)
  return values.map((v) => v === top)
}

/** What the percentiles mean, when that needs saying: everyone against one position, or each
 * in his own when those differ (then they can't be read across). Null when all share one. */
export function rankingNote(view: CompareView): string | null {
  const groups = view.players.map((p) => p.group)
  const first = groups.find((g) => g !== null)
  if (view.against !== null) {
    const outside = view.players.filter((p) => p.outside_group).map((p) => p.name)
    const base = first
      ? `Everyone is ranked against the ${first.size} ${first.role}s with at least ${first.min_minutes} minutes.`
      : `Nobody could be ranked against ${view.against}.`
    return outside.length === 0
      ? base
      : `${base} ${listNames(outside)} ${outside.length === 1 ? 'isn’t' : 'aren’t'} one of them, so ${outside.length === 1 ? 'he’s' : 'they’re'} compared with the group without being added to it.`
  }
  const roles = new Set(groups.map((g) => g?.role ?? null))
  if (roles.size <= 1) return null
  const each = view.players
    .map((p) =>
      p.group ? `${p.name} among ${p.group.size} ${p.group.role}s` : `${p.name} not ranked`,
    )
    .join(', ')
  return `Each player is ranked within his own position (${each}), so percentiles can’t be read across players. Choose one position under “Ranked against” to rank everyone together.`
}

function listNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}
