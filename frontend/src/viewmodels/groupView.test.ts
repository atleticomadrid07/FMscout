import { describe, expect, it } from 'vitest'

import type { Schemas } from '../api/client'
import {
  axisUnit,
  defaultPlot,
  formatGroupValue,
  formatPlots,
  LABELLED_BEST,
  MAX_PLOTS,
  median,
  nextPlot,
  parsePlots,
  scatterOf,
  stripsOf,
  validPlots,
  type FocusPlayer,
} from './groupView'
import type { StatLine } from './statLine'

type View = Schemas['GroupViewOut']
type Metric = View['metrics'][number]

const METRICS = new Map(
  (
    [
      ['npxg', 'outfield'],
      ['xa', 'outfield'],
      ['shots', 'outfield'],
      ['tackles', 'outfield'],
      ['saves', 'gk'],
      ['goals_prevented', 'gk'],
      ['minutes_rating', 'all'],
    ] as const
  ).map(([code, applies_to]) => [code, { applies_to }]),
)

describe('plots in the URL', () => {
  it.each([
    [null, []],
    ['', []],
    ['npxg:xa', [{ x: 'npxg', y: 'xa' }]],
    [
      ' npxg : xa ,shots:tackles',
      [
        { x: 'npxg', y: 'xa' },
        { x: 'shots', y: 'tackles' },
      ],
    ],
    ['npxg,a:b:c,:xa,npxg:', []],
  ])('parsePlots(%j)', (text, expected) => {
    expect(parsePlots(text)).toEqual(expected)
  })

  it('leaves the single default scatter out of the URL', () => {
    expect(formatPlots([defaultPlot('W')], 'W')).toBeNull()
    expect(formatPlots([], 'W')).toBeNull()
    expect(formatPlots([{ x: 'xa', y: 'npxg' }], 'W')).toBe('xa:npxg')
    expect(formatPlots([defaultPlot('W'), { x: 'shots', y: 'xa' }], 'W')).toBe('npxg:xa,shots:xa')
  })

  it('defaults to npxG × xA, keepers to goals prevented × saves', () => {
    expect(defaultPlot('ST')).toEqual({ x: 'npxg', y: 'xa' })
    expect(defaultPlot('GK')).toEqual({ x: 'goals_prevented', y: 'saves' })
  })
})

describe('validPlots', () => {
  it.each([
    ['unknown metric', [{ x: 'npxg', y: 'nope' }]],
    ['keeper stat for a winger', [{ x: 'npxg', y: 'saves' }]],
    ['same stat twice', [{ x: 'npxg', y: 'npxg' }]],
  ])('drops a %s (and falls back to the default)', (_, plots) => {
    expect(validPlots(plots, 'W', METRICS)).toEqual([defaultPlot('W')])
  })

  it('keeps good ones in order, drops repeats, stops at the maximum', () => {
    const plots = [
      { x: 'shots', y: 'xa' },
      { x: 'shots', y: 'xa' },
      { x: 'npxg', y: 'minutes_rating' },
      { x: 'npxg', y: 'xa' },
      { x: 'tackles', y: 'xa' },
      { x: 'xa', y: 'npxg' },
    ]
    const valid = validPlots(plots, 'W', METRICS)
    expect(valid).toHaveLength(MAX_PLOTS)
    expect(valid[0]).toEqual({ x: 'shots', y: 'xa' })
    expect(valid[1]).toEqual({ x: 'npxg', y: 'minutes_rating' })
  })
})

describe('nextPlot', () => {
  const template = ['npxg', 'shots', 'touches', 'xa', 'chances']
  it('takes the next template pair not shown yet', () => {
    expect(nextPlot([defaultPlot('W')], template, 'W')).toEqual({ x: 'npxg', y: 'shots' })
    expect(nextPlot([{ x: 'npxg', y: 'shots' }], template, 'W')).toEqual({ x: 'touches', y: 'xa' })
  })
  it('falls back to the default when every pair is shown', () => {
    const shown = [
      { x: 'npxg', y: 'shots' },
      { x: 'touches', y: 'xa' },
    ]
    expect(nextPlot(shown, template, 'W')).toEqual(defaultPlot('W'))
  })
})

describe('values', () => {
  const per90 = { basis: 'per90', rate_scale: null } as const
  it.each([
    [0.4567, per90, 'count', '0.46'],
    [412.4, per90, 'distance', '412 m'],
    [null, per90, 'count', '—'],
    [0.873, { basis: 'rate', rate_scale: 'share' } as const, 'fraction', '87.3%'],
    [71.25, { basis: 'rate', rate_scale: 'percent' } as const, 'fraction', '71.3%'],
  ])('formatGroupValue(%s)', (value, metric, kind, expected) => {
    expect(formatGroupValue(value, metric, kind)).toBe(expected)
  })

  it('names axis units', () => {
    expect(axisUnit({ basis: 'rate', rate_scale: 'share' }, 'fraction')).toBe('%')
    expect(axisUnit({ basis: 'per90', rate_scale: null }, 'distance')).toBe(' m')
    expect(axisUnit({ basis: 'per90', rate_scale: null }, 'count')).toBe('')
  })

  it.each([
    [[], null],
    [[3], 3],
    [[4, 1, 3], 3],
    [[4, 1, 3, 2], 2.5],
  ])('median(%j) = %s', (values, expected) => {
    expect(median(values)).toBe(expected)
  })
})

function metric(code: string, extra: Partial<Metric> = {}): Metric {
  return {
    metric: code, label: code, basis: 'per90', rate_scale: null, model: false,
    direction: 'higher', ranked_among: 0, ...extra,
  } // prettier-ignore
}

/** Players p0..pN with values and percentiles on `a` and `b`; null = no percentile. */
function view(
  rows: [number | null, number | null, number | null, number | null][],
  b = metric('b'),
): View {
  return {
    provenance: { source: 'pitchapi', scope: 's', competition: 'L', season: '2025/2026', computed_at: null },
    group: { role: 'W', size: rows.length, min_minutes: 855, small_sample: false, stored: true },
    metrics: [metric('a'), b],
    sort: 'a',
    players: rows.map(([va, pa, vb, pb], i) => ({
      id: `p${i}`, name: `Player ${i}`, team: 'T', minutes: 1000,
      values: {
        a: { value: va, total: null, attempts: null, minutes: 1000, pct: pa, reason: null },
        b: { value: vb, total: null, attempts: null, minutes: 1000, pct: pb, reason: null },
      },
    })),
  } // prettier-ignore
}

describe('scatterOf', () => {
  it('leaves out players without a percentile on either stat, and counts them', () => {
    const s = scatterOf(
      view([
        [0.5, 90, 0.2, 80],
        [0.1, 10, 1.0, null], // a rate on too few attempts: value but no percentile
        [null, null, 0.3, 50], // no data
        [0.3, 50, 0.1, 20],
      ]),
      { x: 'a', y: 'b' },
    )!
    expect(s.points.map((p) => p.id)).toEqual(['p0', 'p3'])
    expect(s.leftOut).toBe(2)
    expect(s.medianX).toBeCloseTo(0.4)
    expect(s.medianY).toBeCloseTo(0.15)
  })

  it('flips a lower-is-better percentile and shows a share as a percent', () => {
    const lower = metric('b', { direction: 'lower', basis: 'rate', rate_scale: 'share' })
    const s = scatterOf(view([[0.5, 90, 0.25, 10]], lower), { x: 'a', y: 'b' })!
    expect(s.points[0]).toMatchObject({ x: 0.5, y: 25, rawY: 0.25, xPct: 90, yPct: 90 })
  })

  it('names the best on both stats together, plus the best on each', () => {
    const rows: [number, number, number, number][] = [
      [1, 99, 0, 1], // best on a alone
      [0, 1, 1, 99], // best on b alone
      ...Array.from({ length: 8 }, (_, i): [number, number, number, number] => [
        0.5,
        60 + i,
        0.5,
        60 + i,
      ]),
    ]
    const s = scatterOf(view(rows), { x: 'a', y: 'b' })!
    const named = s.points.filter((p) => p.labelled).map((p) => p.id)
    expect(named).toHaveLength(LABELLED_BEST + 2)
    expect(named).toEqual(expect.arrayContaining(['p0', 'p1', 'p9', 'p8', 'p7', 'p6', 'p5']))
  })

  it('is undefined when the response lacks a stat', () => {
    expect(scatterOf(view([]), { x: 'a', y: 'zzz' })).toBeUndefined()
  })
})

function statLine(
  code: string,
  value: number | null,
  pct: number | null,
  extra: Partial<StatLine> = {},
): StatLine {
  return {
    metric: code, label: code, kind: 'count', basis: 'per90', model: false, direction: 'higher',
    total: null, attempts: null, per90: value, rate: null, rate_scale: null, minutes: 1000,
    matches: 10, pct, ranked_among: 3, reason: pct === null ? 'not ranked: below 855 min' : null,
    ...extra,
  } // prettier-ignore
}

function focusOf(id: string, lines: StatLine[]): FocusPlayer {
  return {
    id,
    name: 'Me',
    team: 'Mine',
    minutes: 1000,
    lines: new Map(lines.map((l) => [l.metric, l])),
  }
}

describe('scatterOf with the viewed player', () => {
  const rows: [number, number, number, number][] = [
    [0.5, 90, 0.2, 80],
    [0.3, 50, 0.1, 20],
    [0.1, 10, 0.4, 95],
  ]

  it('a member: drawn last from his lines, named, in the medians, not outside', () => {
    const s = scatterOf(view(rows), { x: 'a', y: 'b' }, focusOf('p1', [statLine('a', 0.3, 50), statLine('b', 0.1, 20)]))!
    expect(s.points.map((p) => p.id)).toEqual(['p0', 'p2', 'p1'])
    expect(s.points.at(-1)).toMatchObject({ focus: true, outside: false, labelled: true })
    expect(s.medianX).toBeCloseTo(0.3) // of all three
    expect(s.leftOut).toBe(0)
  }) // prettier-ignore

  it('an outsider: drawn hollow-ready, kept out of the medians, even without a percentile', () => {
    const s = scatterOf(view(rows), { x: 'a', y: 'b' }, focusOf('me', [statLine('a', 2, null), statLine('b', 1, 99)]))!
    expect(s.points.at(-1)).toMatchObject({ id: 'me', outside: true, xPct: null, yPct: 99, x: 2 })
    expect(s.medianX).toBeCloseTo(0.3) // members only
    expect(s.focusMissing).toBeNull()
  }) // prettier-ignore

  it('says why he isn’t drawn when he has no value', () => {
    const s = scatterOf(view(rows), { x: 'a', y: 'b' }, focusOf('me', [statLine('a', 1, 50)]))!
    expect(s.points.some((p) => p.focus)).toBe(false)
    expect(s.focusMissing).toBe('Me isn’t on it: no b value')
  }) // prettier-ignore
})

describe('stripsOf', () => {
  it('places members and him between worst and best, better to the right', () => {
    const lower = metric('b', { direction: 'lower' })
    const [a, b] = stripsOf(view([[0, 10, 4, 90], [2, 90, 0, 10], [1, 50, 2, 50]], lower), focusOf('p2', [statLine('a', 1, 50), statLine('b', 2, 50, { direction: 'lower' })]))
    expect(a!.dots.map((d) => [d.id, d.pos])).toEqual([['p0', 0], ['p1', 1]])
    expect(a!.focus).toMatchObject({ value: 1, pos: 0.5, outside: false, pct: { value: 50 } })
    expect([a!.worst, a!.best]).toEqual([0, 2])
    // Lower is better: the lowest value is at the right, and the percentile is flipped.
    expect(b!.dots.map((d) => [d.id, d.pos])).toEqual([['p0', 0], ['p1', 1]])
    expect([b!.worst, b!.best]).toEqual([4, 0])
  }) // prettier-ignore

  it('leaves out members without a percentile, and widens the range for an outsider', () => {
    const [a] = stripsOf(view([[0, 10, 0, 0], [1, null, 0, 0], [2, 90, 0, 0]]), focusOf('me', [statLine('a', 4, null)]))
    expect(a!.dots.map((d) => d.id)).toEqual(['p0', 'p2'])
    expect(a!.focus).toMatchObject({ value: 4, pos: 1, outside: true, pct: null })
    expect(a!.focusReason).toBe('not ranked: below 855 min')
  }) // prettier-ignore

  it('has no dot for him without a value, and says why', () => {
    const [, b] = stripsOf(view([[0, 10, 0, 10]]), focusOf('me', [statLine('a', 1, 50)]))
    expect(b!.focus).toBeNull()
    expect(b!.focusReason).toBe('no data')
  }) // prettier-ignore
})
