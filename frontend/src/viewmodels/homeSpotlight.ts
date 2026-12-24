/** The home page's spotlight: a snapshot written by `npm run spotlight` (scripts/spotlight.mjs)
 * from the API, so the page shows real numbers without a request per visit. Read and checked
 * here once; a malformed file shows no spotlight rather than wrong numbers. */
import { ordinal } from '../lib/ordinal'
import { formatPer90, formatRate, type StatLine } from './statLine'

type Basis = StatLine['basis']
type Direction = StatLine['direction']
type RateScale = StatLine['rate_scale']

export type SpotlightStat = {
  metric: string
  label: string
  kind: string
  basis: Basis
  direction: Direction
  per90: number | null
  rate: number | null
  rate_scale: RateScale
  pct: number
  ranked_among: number | null
}

export type SpotlightPlayer = {
  id: string
  name: string
  team: string | null
  image_url: string | null
  minutes: number
  matches: number
  position: { role: string; label: string }
  group: { role: string; size: number; min_minutes: number }
  stats: SpotlightStat[]
}

export type Snapshot = {
  generated_at: string
  provenance: { source: string; scope: string; competition: string; season: string }
  season: { matches: number; ranked_players: number; positions: number }
  players: SpotlightPlayer[]
}

const BASES: readonly Basis[] = ['per90', 'rate']
const DIRECTIONS: readonly Direction[] = ['higher', 'lower', 'none']
const RATE_SCALES: readonly RateScale[] = ['share', 'percent', 'metres', null]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNumOrNull = (v: unknown) => v === null || isNum(v)
const isStrOrNull = (v: unknown) => v === null || isStr(v)

function isStat(v: unknown): v is SpotlightStat {
  return (
    isRecord(v) &&
    isStr(v.metric) &&
    isStr(v.label) &&
    isStr(v.kind) &&
    BASES.includes(v.basis as Basis) &&
    DIRECTIONS.includes(v.direction as Direction) &&
    isNumOrNull(v.per90) &&
    isNumOrNull(v.rate) &&
    RATE_SCALES.includes(v.rate_scale as RateScale) &&
    isNum(v.pct) &&
    isNumOrNull(v.ranked_among)
  )
}

function isPlayer(v: unknown): v is SpotlightPlayer {
  return (
    isRecord(v) &&
    isStr(v.id) &&
    isStr(v.name) &&
    isStrOrNull(v.team) &&
    isStrOrNull(v.image_url) &&
    isNum(v.minutes) &&
    isNum(v.matches) &&
    isRecord(v.position) &&
    isStr(v.position.role) &&
    isStr(v.position.label) &&
    isRecord(v.group) &&
    isStr(v.group.role) &&
    isNum(v.group.size) &&
    isNum(v.group.min_minutes) &&
    Array.isArray(v.stats) &&
    v.stats.every(isStat)
  )
}

/** The snapshot, or null when the file isn't the shape the script writes. */
export function readSnapshot(raw: unknown): Snapshot | null {
  if (
    !isRecord(raw) ||
    !isStr(raw.generated_at) ||
    !isRecord(raw.provenance) ||
    !isStr(raw.provenance.source) ||
    !isStr(raw.provenance.scope) ||
    !isStr(raw.provenance.competition) ||
    !isStr(raw.provenance.season) ||
    !isRecord(raw.season) ||
    !isNum(raw.season.matches) ||
    !isNum(raw.season.ranked_players) ||
    !isNum(raw.season.positions) ||
    !Array.isArray(raw.players) ||
    !raw.players.every(isPlayer)
  ) {
    return null
  }
  return raw as Snapshot
}

/** Lower-is-better stats are flipped, so a longer bar is always better. */
export function displayPct(stat: Pick<SpotlightStat, 'pct' | 'direction'>): number {
  return stat.direction === 'lower' ? 100 - stat.pct : stat.pct
}

export type SpotlightStatView = {
  label: string
  value: string
  unit: string
  pct: number
  rank: string
}

export function statView(stat: SpotlightStat): SpotlightStatView {
  const pct = displayPct(stat)
  const rate = stat.basis === 'rate'
  return {
    label: stat.label,
    value: rate ? formatRate(stat.rate, stat.rate_scale) : formatPer90(stat.per90, stat.kind),
    unit: rate ? '' : 'per 90',
    pct,
    rank: ordinal(Math.round(pct)),
  }
}

/** "24 Dec 2026"; the raw text if it isn't a date. */
export function snapshotDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** The slide after `index`, wrapping round; `step` -1 goes back. */
export function stepIndex(index: number, count: number, step: 1 | -1 = 1): number {
  if (count <= 0) return 0
  return (((index + step) % count) + count) % count
}

/** Ease-out cubic progress of a count-up at time fraction t (0–1), rounded to a whole number. */
export function countUpValue(target: number, t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1)
  return Math.round(target * (1 - (1 - clamped) ** 3))
}
