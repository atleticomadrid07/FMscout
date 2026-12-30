import { describe, expect, it } from 'vitest'

import type { ComparePlayer, CompareRow } from '../viewmodels/compareView'
import { compareRadarOption, wrapLabel } from './compareOptions'
import type { ChartTokens } from './tokens'

const TOKENS: ChartTokens = {
  font: 'sans-serif', text: '#111', muted: '#666', surface: '#fff', border: '#ddd',
  grid: '#eee', baseline: '#ccc', neutral: '#999', sections: [], series: ['#257de0', '#f47230', '#00b894'],
} // prettier-ignore

const ROWS: CompareRow[] = ['npxg', 'shots', 'dispossessed'].map((metric, i) => ({
  section: 'Attack',
  metric: { metric, label: `<${metric}>`, basis: 'per90', rate_scale: null, model: false,
    direction: i === 2 ? 'lower' : 'higher' },
  cells: [{ value: '1', pct: 10 + i, rank: `${10 + i}th`, reason: null, best: false },
    { value: '2', pct: 50 + i, rank: `${50 + i}th`, reason: null, best: false }],
})) // prettier-ignore

function player(name: string, outside: boolean): ComparePlayer {
  return { id: name, name, team: null, minutes: 900, peer_role: 'ST', outside_group: outside,
    group: { role: 'W', size: 65, min_minutes: 855, small_sample: false, stored: true }, values: {} }
} // prettier-ignore

type Series = {
  name: string
  lineStyle: { color: string; type: string }
  data: { value: number[] }[]
}
type Option = {
  legend?: { data: string[] }
  radar: { indicator: { name: string; max: number }[] }
  series: Series[]
  tooltip: { formatter: (p: { seriesIndex: number }) => string }
}

const PLAYERS = [
  { player: player('Salah', false), name: 'Salah', column: 0, colour: 0 },
  { player: player('Haaland', true), name: 'Haaland (outside W)', column: 1, colour: 1 },
]

describe('compareRadarOption', () => {
  const option = compareRadarOption(ROWS, PLAYERS, TOKENS) as unknown as Option

  it('compareRadarOption_OnePolygonPerPlayerInHisColour', () => {
    expect(option.series.map((s) => [s.name, s.lineStyle.color, s.data[0]?.value])).toEqual([
      ['Salah', '#257de0', [10, 11, 12]],
      ['Haaland (outside W)', '#f47230', [50, 51, 52]],
    ])
    expect(option.legend?.data).toEqual(['Salah', 'Haaland (outside W)'])
  })

  it('compareRadarOption_Outsider_Dashed', () => {
    expect(option.series.map((s) => s.lineStyle.type)).toEqual(['solid', 'dashed'])
  })

  it('compareRadarOption_AxesArePercentilesWithFlippedMark', () => {
    expect(option.radar.indicator.map((i) => [i.name, i.max])).toEqual([
      ['<npxg>', 100],
      ['<shots>', 100],
      ['<dispossessed> ↓', 100],
    ])
  })

  it('compareRadarOption_Tooltip_EscapesAndUsesHisColumn', () => {
    const html = option.tooltip.formatter({ seriesIndex: 1 })
    expect(html).toContain('&#60;npxg&#62;: 50th')
    expect(html).not.toContain('<npxg>')
  })

  it('compareRadarOption_Compact_NoLegend', () => {
    const compact = compareRadarOption(ROWS, [PLAYERS[0]!], TOKENS, true) as unknown as Option
    expect(compact.legend).toBeUndefined()
  })
})

describe('wrapLabel', () => {
  it.each([
    ['Shots', 'Shots'],
    ['Touches in opposition box', 'Touches in\nopposition\nbox'],
    ['Progressive carries', 'Progressive\ncarries'],
    ['Supercalifragilistic word', 'Supercalifragilistic\nword'],
  ])('wrapLabel_%s', (text, wrapped) => {
    expect(wrapLabel(text, 12)).toBe(wrapped)
  })
})
