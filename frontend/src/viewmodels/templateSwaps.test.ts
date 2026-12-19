import { describe, expect, it } from 'vitest'

import type { StatLine } from './statLine'
import {
  appliesToRole,
  formatSwaps,
  parseSwaps,
  swappedSections,
  templateSlots,
  validSwaps,
  withSwap,
  type Metric,
  type Template,
} from './templateSwaps'

function metric(code: string, applies_to: Metric['applies_to'] = 'outfield'): Metric {
  return {
    code, label: code.toUpperCase(), category: 'Shooting', display_order: 0, unit: 'count',
    kind: 'count', source: 'pitchapi_players', basis: 'per90', model: false, direction: 'higher',
    outcome: false, volume_of: null, applies_to, min_attempts: null, description: '',
  } // prettier-ignore
}

const METRICS = new Map(
  [
    ...['npxg', 'shots', 'xa', 'xg', 'sca', 'goals'].map((code) => metric(code)),
    metric('saves', 'gk'),
    metric('touches', 'all'),
  ].map((m) => [m.code, m]),
)

const WINGER: Template = {
  peer_role: 'W',
  sections: [
    { name: 'Shooting', metrics: ['npxg', 'shots'] },
    { name: 'Creation', metrics: ['xa'] },
  ],
}

function line(code: string, pct: number): StatLine {
  return {
    metric: code, label: code, kind: 'count', basis: 'per90', model: false, direction: 'higher',
    total: 7, attempts: null, per90: 0.29, rate: null, rate_scale: null, minutes: 2148,
    matches: 27, pct, ranked_among: 65, reason: null,
  } // prettier-ignore
}

describe('the swap parameter', () => {
  it.each([
    ['nothing', null, []],
    ['empty', '', []],
    ['one', 'npxg:xg', [['npxg', 'xg']]],
    ['several, with spaces', 'npxg:xg, shots:sca', [['npxg', 'xg'], ['shots', 'sca']]],
    ['malformed pairs skipped', 'npxg,:xg,shots:,a:b:c,xa:sca', [['xa', 'sca']]],
  ])('parses %s', (_, text, expected) => {
    expect([...parseSwaps(text)]).toEqual(expected)
  }) // prettier-ignore

  it('round-trips through a URL', () => {
    const swaps = new Map([['npxg', 'xg'], ['shots', 'sca']]) // prettier-ignore
    const url = new URLSearchParams({ swap: formatSwaps(swaps) ?? '' }).toString()
    expect(parseSwaps(new URLSearchParams(url).get('swap'))).toEqual(swaps)
    expect(formatSwaps(new Map())).toBeNull()
  })
})

describe('appliesToRole', () => {
  it.each([
    ['outfield', 'W', true],
    ['outfield', 'GK', false],
    ['gk', 'GK', true],
    ['gk', 'W', false],
    ['all', 'W', true],
    ['all', 'GK', true],
  ] as const)('%s stat, %s: %s', (applies_to, role, expected) => {
    expect(appliesToRole({ applies_to }, role)).toBe(expected)
  })
})

describe('validSwaps', () => {
  it.each([
    ['keeps a good swap', 'npxg:xg', 'npxg:xg'],
    ["puts them in the template's order", 'xa:sca,npxg:xg', 'npxg:xg,xa:sca'],
    ['keeps stats recorded for everyone', 'npxg:touches', 'npxg:touches'],
    ['drops an original the template lacks', 'tackles:xg', null],
    ['drops an unknown stat', 'npxg:nope', null],
    ['drops a keeper stat', 'npxg:saves', null],
    ['drops a swap for itself', 'npxg:npxg', null],
    ['drops a stat already on the chart', 'npxg:shots', null],
    ['keeps the first of two swaps to one stat', 'npxg:xg,shots:xg', 'npxg:xg'],
    ['allows a stat whose own slot was swapped away', 'npxg:shots,shots:sca', 'npxg:shots,shots:sca'],
    ['allows two stats trading places', 'npxg:shots,shots:npxg', 'npxg:shots,shots:npxg'],
    ['undoes swaps that clash once another is dropped', 'npxg:shots,shots:nope', null],
    ['one bad swap leaves the rest', 'npxg:nope,xa:sca', 'xa:sca'],
  ])('%s', (_, text, expected) => {
    expect(formatSwaps(validSwaps(parseSwaps(text), WINGER, METRICS))).toBe(expected)
  }) // prettier-ignore
})

describe('withSwap', () => {
  it('chains to the original, restores it, and leaves its input alone', () => {
    const first = withSwap(new Map(), 'npxg', 'xg')
    const chained = withSwap(first, 'npxg', 'sca')
    expect(formatSwaps(chained)).toBe('npxg:sca')
    expect(formatSwaps(withSwap(chained, 'npxg', 'npxg'))).toBeNull()
    expect(formatSwaps(first)).toBe('npxg:xg')
  })
})

describe('the edited template', () => {
  const swaps = parseSwaps('npxg:goals')

  it('keeps each slot in its section', () => {
    expect(templateSlots(WINGER, swaps)).toEqual([
      { section: 'Shooting', original: 'npxg', shown: 'goals' },
      { section: 'Shooting', original: 'shots', shown: 'shots' },
      { section: 'Creation', original: 'xa', shown: 'xa' },
    ])
  })

  it('fills sections from /stats in template order; no data is null, never 0', () => {
    const sections = swappedSections(WINGER, swaps, [line('shots', 93), line('goals', 80)], METRICS)
    expect(sections.map((s) => [s.name, s.rows.map((r) => [r.metric, r.pct])])).toEqual([
      ['Shooting', [['goals', 80], ['shots', 93]]],
      ['Creation', [['xa', null]]],
    ]) // prettier-ignore
    expect(sections[1]?.rows[0]).toMatchObject({
      label: 'XA', total: null, per90: null, reason: 'no data',
    }) // prettier-ignore
  })
})
