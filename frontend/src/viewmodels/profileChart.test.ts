import { describe, expect, it } from 'vitest'

import { clickedItem, pizzaOption, radarMissing, radarOption } from '../charts/profileOptions'
import type { ChartTokens } from '../charts/tokens'
import { axisLabel, profileItems, tooltipLines } from './profileChart'
import type { StatLine } from './statLine'

// Template rows shaped like /players/{id}/template; values echo Salah's checked W numbers
// (npxG 88.5, shots 93.1), plus a made-up flipped and a missing row.
function row(
  metric: string,
  label: string,
  pct: number | null,
  extra: Partial<StatLine> = {},
): StatLine {
  return {
    metric, label, kind: 'count', basis: 'per90', model: false, direction: 'higher',
    total: 1, attempts: null, per90: 1, rate: null, rate_scale: null, minutes: 2148, matches: 27,
    pct, ranked_among: pct === null ? null : 65, reason: pct === null ? 'needs 15 attempts (has 4)' : null,
    ...extra,
  } // prettier-ignore
}

const SECTIONS = [
  { name: 'Shooting', rows: [row('npxg', 'Non-penalty xG', 88.46, { model: true }), row('shots', 'Shots', 93.08)] },
  { name: 'Security', rows: [row('dispossessed', 'Dispossessed', 20, { direction: 'lower' }), row('dribbles_completed', 'Dribble success %', null)] },
] // prettier-ignore

const TOKENS: ChartTokens = {
  font: 'sans-serif', text: '#111', muted: '#666', surface: '#fff', border: '#ddd', grid: '#eee', baseline: '#ccc',
  neutral: '#999', sections: ['#a1', '#a2', '#a3', '#a4', '#a5'], series: ['#s1', '#s2', '#s3'],
} // prettier-ignore

describe('profileItems', () => {
  it('keeps template order and sections, flips lower-is-better, keeps nulls', () => {
    const items = profileItems(SECTIONS)
    expect(items.map((i) => [i.metric, i.sectionIndex, i.pctText])).toEqual([
      ['npxg', 0, '88th'],
      ['shots', 0, '93rd'],
      ['dispossessed', 1, '80th'],
      ['dribbles_completed', 1, '—'],
    ])
    expect(axisLabel(items[2]!)).toBe('Dispossessed ↓\n80th')
    expect(tooltipLines(items[0]!)[0]).toBe('Non-penalty xG (model)')
    expect(tooltipLines(items[3]!).at(-1)).toBe('No percentile: needs 15 attempts (has 4)')
  })
})

describe('pizzaOption', () => {
  it('draws one stacked series per section plus a track, nothing for a missing percentile', () => {
    const option = pizzaOption(profileItems(SECTIONS), TOKENS) as {
      series: { name: string; data: unknown[]; itemStyle: { color: string } }[]
    }
    expect(option.series.map((s) => s.name)).toEqual(['track', 'Shooting', 'Security'])
    expect(
      option.series[1]?.data.map((d) => (d === '-' ? d : (d as { value: number }).value)),
    ).toEqual([88.46, 93.08, '-', '-'])
    expect(
      option.series[2]?.data.map((d) => (d === '-' ? d : (d as { value: number }).value)),
    ).toEqual(['-', '-', 80, '-'])
    expect(option.series[2]?.itemStyle.color).toBe('#a2')
  })
})

describe('radarOption', () => {
  it('plots display percentiles and leaves stats without one off (never at 0)', () => {
    const items = profileItems(SECTIONS)
    const option = radarOption(items, TOKENS, 'Test') as {
      series: { data: { value: unknown[] }[] }[]
      radar: { indicator: { max: number }[] }
    }
    // Clockwise from the top like the pizza: first metric, then the rest reversed.
    expect(option.series[0]?.data[0]?.value).toEqual([88.46, 80, 93.08])
    expect(option.radar.indicator).toHaveLength(3)
    expect(option.radar.indicator.every((i) => i.max === 100)).toBe(true)
    expect(radarMissing(items).map((i) => i.metric)).toEqual(['dribbles_completed'])
  })
})

describe('clickedItem', () => {
  const items = profileItems(SECTIONS)
  const label = axisLabel(items[2]!)

  it.each([
    ['a wedge or its track', { componentType: 'series', seriesType: 'bar', dataIndex: 3 }, 'dribbles_completed'],
    ['a pizza label', { componentType: 'angleAxis', value: label }, 'dispossessed'],
    ['a polygon label', { componentType: 'radar', name: label }, 'dispossessed'],
    ['the polygon itself', { componentType: 'series', seriesType: 'radar', dataIndex: 0 }, undefined],
    ['anything else', { componentType: 'legend' }, undefined],
  ])('%s', (_, click, metric) => {
    expect(clickedItem(click, items)?.metric).toBe(metric)
  }) // prettier-ignore
})

describe('label tooltips', () => {
  it('show the stat’s details on both charts', () => {
    const items = profileItems(SECTIONS)
    type Tip = { tooltip: { formatter: (p: { name: string }) => string } }
    const pizza = pizzaOption(items, TOKENS) as { angleAxis: Tip }
    const polygon = radarOption(items, TOKENS, 'Test') as { radar: Tip }
    for (const { tooltip } of [pizza.angleAxis, polygon.radar]) {
      const html = tooltip.formatter({ name: axisLabel(items[1]!) })
      expect(html).toContain('<strong>Shots</strong>')
      expect(html).toContain('93rd percentile of 65 ranked')
    }
  })
})
