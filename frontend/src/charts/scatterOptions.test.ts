import { describe, expect, it } from 'vitest'

import type { Scatter } from '../viewmodels/groupView'
import { scatterOption } from './scatterOptions'
import type { ChartTokens } from './tokens'

const TOKENS: ChartTokens = {
  font: 'sans-serif', text: '#111', muted: '#666', surface: '#fff', border: '#ddd',
  grid: '#eee', baseline: '#ccc', neutral: '#999', sections: [], series: ['#257de0', '#f47230'],
} // prettier-ignore

function scatter(yDirection: 'higher' | 'lower'): Scatter {
  const axis = (metric: string, direction: 'higher' | 'lower') => ({
    metric, label: metric, basis: 'per90' as const, rate_scale: null, model: false, direction,
    ranked_among: 2,
  }) // prettier-ignore
  const point = (id: string, labelled: boolean) => ({
    id, name: `<${id}>`, team: 'T', minutes: 900, x: 1, y: 2, rawX: 1, rawY: 2, xPct: 50,
    yPct: 50, labelled, focus: false, outside: false,
  }) // prettier-ignore
  return {
    x: axis('npxg', 'higher'),
    y: axis('dispossessed', yDirection),
    points: [point('a', true), point('b', false)],
    leftOut: 0,
    medianX: 0.3,
    medianY: 1.2,
    focusMissing: null,
  }
}

type Axis = { inverse: boolean; name: string }
type Series = {
  data: { label: { show: boolean; position: string } }[]
  markLine: { data: unknown[] }
}
const option = (s: Scatter) =>
  scatterOption(s, TOKENS, { x: '', y: '' }, { x: 'count', y: 'count' }) as {
    xAxis: Axis
    yAxis: Axis
    series: Series[]
    tooltip: { formatter: (p: { dataIndex: number }) => string }
  }

describe('scatterOption', () => {
  it('reverses a lower-is-better axis so top right stays best', () => {
    const o = option(scatter('lower'))
    expect(o.xAxis.inverse).toBe(false)
    expect(o.yAxis.inverse).toBe(true)
    expect(o.yAxis.name).toBe('dispossessed ↓')
    expect(option(scatter('higher')).yAxis.inverse).toBe(false)
  })

  it('draws both medians and names only the labelled players', () => {
    const series = option(scatter('higher')).series[0]!
    expect(series.markLine.data).toEqual([{ xAxis: 0.3 }, { yAxis: 1.2 }])
    expect(series.data.map((d) => d.label.show)).toEqual([true, false])
  })

  it('puts names on the side facing the middle, also on a reversed axis', () => {
    const s = scatter('higher')
    s.points = [
      { ...s.points[0]!, x: 0 },
      { ...s.points[1]!, x: 1, labelled: true },
    ]
    const sides = (o: ReturnType<typeof option>) => o.series[0]!.data.map((d) => d.label.position)
    expect(sides(option(s))).toEqual(['right', 'left'])
    s.x = { ...s.x, direction: 'lower' } // reversed: 0 is drawn on the right
    expect(sides(option(s))).toEqual(['left', 'right'])
  })

  it('draws the viewed player on top, named, hollow when he’s outside the group', () => {
    const s = scatter('higher')
    s.points = [
      ...s.points,
      { ...s.points[0]!, id: 'me', name: 'Me', labelled: true, focus: true, outside: true, xPct: null },
    ]
    const o = option(s) as unknown as {
      series: { data: { symbolSize?: number; itemStyle?: { color: string; borderColor: string } }[]; labelLayout: (p: { dataIndex: number }) => { hideOverlap: boolean } }[]
      tooltip: { formatter: (p: { dataIndex: number }) => string }
    }
    const me = o.series[0]!.data[2]!
    expect(me.symbolSize).toBe(14)
    expect(me.itemStyle).toMatchObject({ color: TOKENS.surface, borderColor: '#f47230' })
    expect(o.series[0]!.labelLayout({ dataIndex: 2 }).hideOverlap).toBe(false)
    expect(o.series[0]!.labelLayout({ dataIndex: 0 }).hideOverlap).toBe(true)
    expect(o.tooltip.formatter({ dataIndex: 2 })).toMatch(/not in this group.*not ranked/)
  }) // prettier-ignore

  it('escapes names in the tooltip', () => {
    const html = option(scatter('higher')).tooltip.formatter({ dataIndex: 0 })
    expect(html).toContain('&#60;a&#62;')
    expect(html).not.toContain('<a>')
  })
})
