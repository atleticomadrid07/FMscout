import { describe, expect, it } from 'vitest'

import type { Schemas } from '../api/client'
import {
  bestValues,
  compareRows,
  compareTemplate,
  formatPlayers,
  MAX_PLAYERS,
  parsePlayers,
  rankingNote,
  withoutPlayer,
  withPlayer,
  type ComparePlayer,
  type CompareView,
} from './compareView'
import type { Metric, Slot } from './templateSwaps'

type Group = Schemas['GroupOut']
const group = (role: string, size: number): Group => ({
  role, size, min_minutes: 855, small_sample: false, stored: true,
}) // prettier-ignore

function value(v: number | null, pct: number | null, reason: string | null = null) {
  return { value: v, total: null, attempts: null, minutes: 900, pct, ranked_among: 65, reason }
}

function player(
  id: string,
  name: string,
  g: Group | null,
  values: ComparePlayer['values'],
  outside = false,
): ComparePlayer {
  return { id, name, team: 'Town', minutes: 2000, peer_role: g?.role ?? null, group: g, outside_group: outside, values }
} // prettier-ignore

const METRICS: CompareView['metrics'] = [
  { metric: 'npxg', label: 'Non-penalty xG', basis: 'per90', rate_scale: null, model: true, direction: 'higher' },
  { metric: 'dispossessed', label: 'Dispossessed', basis: 'per90', rate_scale: null, model: false, direction: 'lower' },
  { metric: 'pass_pct', label: 'Pass completion %', basis: 'rate', rate_scale: 'share', model: false, direction: 'higher' },
] // prettier-ignore

function view(players: ComparePlayer[], against: string | null = null): CompareView {
  return {
    provenance: { source: 'pitchapi', scope: 'l_X', competition: 'League', season: '2025/2026', computed_at: null },
    template: null, against, min_minutes: 855, stored: true, metrics: METRICS, players,
  }
} // prettier-ignore

const SALAH = player('p_1', 'Salah', group('W', 65), {
  npxg: value(0.4, 90),
  dispossessed: value(1.5, 30),
  pass_pct: value(0.81, 60),
})
const HAALAND = player('p_2', 'Haaland', group('ST', 33), {
  npxg: value(0.68, 98),
  dispossessed: value(null, null, 'no data'),
  pass_pct: value(0.7, 20),
})

const SLOTS: Slot[] = [
  { section: 'Shooting', original: 'npxg', shown: 'npxg' },
  { section: 'Possession', original: 'dispossessed', shown: 'dispossessed' },
  { section: 'Possession', original: 'xa', shown: 'pass_pct' },
]
const KINDS = new Map([['npxg', { kind: 'model' }], ['dispossessed', { kind: 'count' }]]) as unknown as ReadonlyMap<string, Metric> // prettier-ignore

describe('players in the URL', () => {
  it.each([
    [null, []],
    ['', []],
    ['p_1,p_2', ['p_1', 'p_2']],
    [' p_1 , p_1 ,p_2', ['p_1', 'p_2']],
    ['p_1,<script>,p 2,p_3', ['p_1', 'p_3']],
    ['a,b,c,d,e,f,g,h', ['a', 'b', 'c', 'd', 'e', 'f']],
  ])('parsePlayers_%j_KeepsValidUniqueIds', (text, ids) => {
    expect(parsePlayers(text)).toEqual(ids)
  })

  it('formatPlayers_Empty_IsNull', () => {
    expect(formatPlayers([])).toBeNull()
    expect(formatPlayers(['p_1', 'p_2'])).toBe('p_1,p_2')
  })

  it('withPlayer_AddsAtTheEndOnceAndNotPastTheLimit', () => {
    expect(withPlayer(['p_1'], 'p_2')).toEqual(['p_1', 'p_2'])
    expect(withPlayer(['p_1'], 'p_1')).toEqual(['p_1'])
    const full = Array.from({ length: MAX_PLAYERS }, (_, i) => `p_${i}`)
    expect(withPlayer(full, 'p_new')).toEqual(full)
  })

  it('withoutPlayer_RemovesHimOnly', () => {
    expect(withoutPlayer(['p_1', 'p_2', 'p_3'], 'p_2')).toEqual(['p_1', 'p_3'])
  })
})

describe('compareTemplate', () => {
  const templates = [
    { id: 'builtin:W', peer_role: 'W', label: 'Winger' },
    { id: 'builtin:ST', peer_role: 'ST', label: 'Striker' },
  ] as Schemas['TemplateOut'][]

  it.each([
    ['ST', 'W', 'ST'],
    ['builtin:ST', 'W', 'ST'],
    [null, 'W', 'W'],
    ['XX', 'W', 'W'],
    [null, null, undefined],
  ])('compareTemplate_tpl%s_first%s_Is%s', (tpl, first, role) => {
    expect(compareTemplate(templates, tpl, first)?.peer_role).toBe(role)
  })
})

describe('bestValues', () => {
  it.each([
    [[1, 2, null], 'higher', [false, true, false]],
    [[1, 2, 1], 'lower', [true, false, true]],
    [[2, 2], 'higher', [false, false]],
    [[1, null], 'higher', [false, false]],
    [[1, 2], 'none', [false, false]],
  ] as const)('bestValues_%j_%s', (values, direction, best) => {
    expect(bestValues(values, direction)).toEqual(best)
  })
})

describe('compareRows', () => {
  const rows = compareRows(view([SALAH, HAALAND]), SLOTS, KINDS)

  it('compareRows_TemplateOrderWithSections', () => {
    expect(rows.map((r) => [r.section, r.metric.metric])).toEqual([
      ['Shooting', 'npxg'],
      ['Possession', 'dispossessed'],
      ['Possession', 'pass_pct'],
    ])
  })

  it('compareRows_ValuesPercentilesAndBest', () => {
    const [npxg, dispossessed, pass] = rows
    expect(npxg?.cells.map((c) => [c.value, c.rank, c.best])).toEqual([
      ['0.40', '90th', false],
      ['0.68', '98th', true],
    ])
    // Lower is better: the percentile is flipped; a lone value isn't "best".
    expect(dispossessed?.cells.map((c) => [c.value, c.rank, c.best])).toEqual([
      ['1.50', '70th', false],
      ['—', '—', false],
    ])
    expect(dispossessed?.cells[1]?.reason).toBe('no data')
    expect(pass?.cells.map((c) => c.value)).toEqual(['81.0%', '70.0%'])
  })

  it('compareRows_MissingValueObject_IsNoDataNotZero', () => {
    const bare = player('p_3', 'Nobody', group('W', 65), {})
    const [npxg] = compareRows(view([SALAH, bare]), SLOTS, KINDS)
    expect(npxg?.cells[1]).toMatchObject({ value: '—', pct: null, reason: 'no data' })
  })
})

describe('rankingNote', () => {
  it('rankingNote_SamePosition_IsNull', () => {
    const other = { ...SALAH, id: 'p_9', name: 'Mbeumo' }
    expect(rankingNote(view([SALAH, other]))).toBeNull()
  })

  it('rankingNote_OwnDifferentPositions_SaysPercentilesDontReadAcross', () => {
    expect(rankingNote(view([SALAH, HAALAND]))).toBe(
      'Each player is ranked within his own position (Salah among 65 Ws, Haaland among 33 STs), so percentiles can’t be read across players. Choose one position under “Ranked against” to rank everyone together.',
    )
  })

  it('rankingNote_Against_NamesTheOutsider', () => {
    const outsider = { ...HAALAND, group: group('W', 65), outside_group: true }
    expect(rankingNote(view([SALAH, outsider], 'W'))).toBe(
      'Everyone is ranked against the 65 Ws with at least 855 minutes. Haaland isn’t one of them, so he’s compared with the group without being added to it.',
    )
  })

  it('rankingNote_AgainstEmptyGroup_SaysNobodyRanked', () => {
    const unranked = { ...SALAH, group: null }
    expect(rankingNote(view([unranked], 'GK'))).toBe('Nobody could be ranked against GK.')
  })
})
