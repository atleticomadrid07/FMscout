/** Stat swaps on a template (slice 4c-2). A swap says "show this stat where that one was" and
 * lives in the URL as `swap=npxg:xg,shots:sca`, keyed by the template's original stat: a
 * metric appears once per template, so a bookmark keeps its meaning if the template is
 * reordered. Pure functions: the panels read the URL and fetch. */
import type { Schemas } from '../api/client'
import type { StatLine } from './statLine'

export type Metric = Schemas['MetricOut']
export type Section = Schemas['TemplateSectionOut']
export type Template = Pick<Schemas['TemplateOut'], 'peer_role' | 'sections'>
/** Original metric code → the code shown in its place. */
export type Swaps = ReadonlyMap<string, string>

/** One place on the chart. `original` never changes; `shown` differs when it's swapped. */
export type Slot = { section: string; original: string; shown: string }

/** The `swap` parameter's pairs. Malformed ones are skipped: a URL is untrusted input. */
export function parseSwaps(text: string | null): Swaps {
  const swaps = new Map<string, string>()
  for (const pair of (text ?? '').split(',')) {
    const [original, shown, ...extra] = pair.split(':').map((part) => part.trim())
    if (original && shown && extra.length === 0) swaps.set(original, shown)
  }
  return swaps
}

/** The `swap` parameter's value, or null to leave it out of the URL. */
export function formatSwaps(swaps: Swaps): string | null {
  return swaps.size === 0 ? null : [...swaps].map((pair) => pair.join(':')).join(',')
}

/** Whether a position has this stat at all (the backend's rule: registry `applies_to`). */
export function appliesToRole(metric: Pick<Metric, 'applies_to'>, peerRole: string): boolean {
  return (
    metric.applies_to === 'all' || metric.applies_to === (peerRole === 'GK' ? 'gk' : 'outfield')
  )
}

export function templateSlots(template: Template, swaps: Swaps): Slot[] {
  return template.sections.flatMap(({ name, metrics }) =>
    metrics.map((original) => ({
      section: name,
      original,
      shown: swaps.get(original) ?? original,
    })),
  )
}

/** Only the swaps that work on this template, in its order. Dropped: an original the template
 * doesn't have, a stat that's unknown or not recorded for the position, and one already shown
 * elsewhere. One bad code would otherwise fail the whole /stats request. */
export function validSwaps(
  swaps: Swaps,
  template: Template,
  metrics: ReadonlyMap<string, Metric>,
): Swaps {
  const valid = new Map<string, string>()
  for (const { original, shown } of templateSlots(template, swaps)) {
    const metric = metrics.get(shown)
    if (shown !== original && metric && appliesToRole(metric, template.peer_role)) {
      valid.set(original, shown)
    }
  }
  // Undoing a swap brings its original back, which can clash with another swap, so repeat
  // until nothing clashes. Each round removes a swap, so this ends.
  for (;;) {
    const clash = lastClash(templateSlots(template, valid))
    if (clash === undefined) return valid
    valid.delete(clash.original)
  }
}

/** The last swapped slot showing a stat that another slot shows too. */
function lastClash(slots: Slot[]): Slot | undefined {
  return slots.findLast(
    (slot) =>
      slot.shown !== slot.original &&
      slots.some((other) => other !== slot && other.shown === slot.shown),
  )
}

/** The swaps after putting `shown` in `original`'s place; the original itself undoes it. */
export function withSwap(swaps: Swaps, original: string, shown: string): Swaps {
  const next = new Map(swaps)
  if (shown === original) next.delete(original)
  else next.set(original, shown)
  return next
}

/** The edited template's sections filled from /stats lines: the shape /template returns. */
export function swappedSections(
  template: Template,
  swaps: Swaps,
  lines: readonly StatLine[],
  metrics: ReadonlyMap<string, Metric>,
): { name: string; rows: StatLine[] }[] {
  const byCode = new Map(lines.map((line) => [line.metric, line]))
  return template.sections.map((section) => ({
    name: section.name,
    rows: section.metrics.flatMap((original) => {
      const code = swaps.get(original) ?? original
      const metric = metrics.get(code)
      const row = byCode.get(code) ?? (metric && emptyLine(metric))
      return row ? [row] : []
    }),
  }))
}

/** A stat the player has no data for (/stats lists it under `missing`): every number null,
 * never 0, so the chart shows a gap. */
function emptyLine(metric: Metric): StatLine {
  return {
    metric: metric.code,
    label: metric.label,
    kind: metric.kind,
    basis: metric.basis,
    model: metric.model,
    direction: metric.direction,
    total: null,
    attempts: null,
    per90: null,
    rate: null,
    rate_scale: null,
    minutes: 0,
    matches: 0,
    pct: null,
    ranked_among: null,
    reason: 'no data',
  }
}
