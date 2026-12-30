import { describe, expect, it } from 'vitest'

import { barRows, LAYERED_MAX, parseChart, radarRows, seriesNames } from './compareChart'
import type { CompareCell, ComparePlayer, CompareRow } from './compareView'

function cell(pct: number | null, reason: string | null = null): CompareCell {
  return { value: pct === null ? '—' : '0.50', pct, rank: pct === null ? '—' : `${pct}th`, reason, best: false }
} // prettier-ignore

function row(metric: string, pcts: (number | null)[], direction: 'higher' | 'lower' = 'higher'): CompareRow {
  return {
    section: 'Attack',
    metric: { metric, label: metric.toUpperCase(), basis: 'per90', rate_scale: null, model: false, direction },
    cells: pcts.map((p) => cell(p, p === null ? 'no data' : null)),
  }
} // prettier-ignore

function player(name: string, outside = false): ComparePlayer {
  return { id: name, name, team: null, minutes: 900, peer_role: 'ST', outside_group: outside,
    group: { role: 'W', size: 65, min_minutes: 855, small_sample: false, stored: true }, values: {} }
} // prettier-ignore

describe('parseChart', () => {
  it.each([
    [null, 'radar'],
    ['bars', 'bars'],
    ['pie', 'radar'],
  ])('parseChart_%s_Is%s', (text, chart) => {
    expect(parseChart(text)).toBe(chart)
  })
})

describe('radarRows', () => {
  it('radarRows_StatMissingForAnyone_LeftOffAndListed', () => {
    const { drawn, missing } = radarRows([
      row('a', [10, 20]),
      row('b', [30, null]),
      row('c', [50, 60]),
      row('d', [70, 80]),
    ])
    expect(missing.map((r) => r.metric.metric)).toEqual(['b'])
    // Clockwise from the top: the first stays, the rest are reversed for ECharts.
    expect(drawn.map((r) => r.metric.metric)).toEqual(['a', 'd', 'c'])
  })

  it('radarRows_NoneDrawable_Empty', () => {
    expect(radarRows([row('a', [null, 1])]).drawn).toEqual([])
  })
})

describe('seriesNames', () => {
  it('seriesNames_Outsider_SaysSoOnTheChart', () => {
    expect(seriesNames([player('Haaland', true), player('Salah')])).toEqual([
      'Haaland (outside W)',
      'Salah',
    ])
  })

  it('seriesNames_RepeatedName_GetsHisTeam', () => {
    const twins = [{ ...player('Gus Ten'), team: 'Rovers' }, { ...player('Gus Ten', true), team: 'Athletic' }]
    expect(seriesNames(twins)).toEqual(['Gus Ten · Rovers', 'Gus Ten · Athletic (outside W)'])
    // The bars name him without the outside note: the hollow bar and its label say it.
    expect(barRows([row('a', [1, 2])], twins)[0]?.bars.map((b) => b.name)).toEqual([
      'Gus Ten · Rovers',
      'Gus Ten · Athletic',
    ])
  }) // prettier-ignore
})

describe('barRows', () => {
  it('barRows_KeepsGapsWithReasonsAndColoursUpToThree', () => {
    const players = [player('A'), player('B', true)]
    const [bars] = barRows([row('dispossessed', [40, null], 'lower')], players)
    expect(bars).toMatchObject({ label: 'DISPOSSESSED', flipped: true })
    expect(bars?.bars).toEqual([
      { name: 'A', pct: 40, rank: '40th', value: '0.50', reason: null, outside: false, colour: 0 },
      { name: 'B', pct: null, rank: '—', value: '—', reason: 'no data', outside: true, colour: 1 },
    ])
  })

  it('barRows_MorePlayersThanColours_OneColour', () => {
    const players = Array.from({ length: LAYERED_MAX + 1 }, (_, i) => player(`P${i}`))
    const [bars] = barRows(
      [
        row(
          'a',
          players.map(() => 50),
        ),
      ],
      players,
    )
    expect(bars?.bars.map((b) => b.colour)).toEqual([null, null, null, null])
  })
})
