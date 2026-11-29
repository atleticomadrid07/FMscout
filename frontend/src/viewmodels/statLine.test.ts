import { describe, expect, it } from 'vitest'

import {
  displayPercentile,
  formatRate,
  formatValue,
  groupByCategory,
  type StatLine,
} from './statLine'

// Shaped like /players/{id}/stats lines; the numbers echo Salah's real ones from the slice-3b
// check (xG 8.16 = 0.342 per 90; passes 610/793) and the fixture keeper's averaged rate.
function line(overrides: Partial<StatLine>): StatLine {
  return {
    metric: 'xg', label: 'xG', kind: 'model', basis: 'per90', model: true, direction: 'higher',
    total: 8.16, attempts: null, per90: 0.3419, rate: null, rate_scale: null, minutes: 2148,
    matches: 27, pct: 91.5, ranked_among: 65, reason: null, ...overrides,
  } // prettier-ignore
}

describe('formatValue', () => {
  it('per 90 and totals for counts and model outputs', () => {
    expect(formatValue(line({}), 'per90')).toBe('0.34')
    expect(formatValue(line({}), 'totals')).toBe('8.16')
    const shots = line({ kind: 'count', model: false, total: 68, per90: 2.849 })
    expect(formatValue(shots, 'totals')).toBe('68')
    expect(formatValue(shots, 'per90')).toBe('2.85')
  })

  it('success rates as a percent, with successes / attempts in totals', () => {
    const passes = line({ kind: 'fraction', basis: 'rate', total: 610, attempts: 793,
      rate: 0.7692, rate_scale: 'share', per90: 25.56 }) // prettier-ignore
    expect(formatValue(passes, 'per90')).toBe('76.9%')
    expect(formatValue(passes, 'totals')).toBe('610 / 793')
  })

  it('averaged keeper rates keep their unit and have no total', () => {
    const accuracy = line({ kind: 'fraction', basis: 'rate', total: null, attempts: 60,
      rate: 80, rate_scale: 'percent' }) // prettier-ignore
    expect(formatValue(accuracy, 'per90')).toBe('80.0%')
    expect(formatValue(accuracy, 'totals')).toBe('80.0%')
    expect(formatRate(31.46, 'metres')).toBe('31.5 m')
  })

  it('distances in metres and missing values as a dash, never 0', () => {
    const carries = line({ kind: 'distance', total: 10234.6, per90: 428.8 })
    expect(formatValue(carries, 'totals')).toBe('10,235 m')
    expect(formatValue(carries, 'per90')).toBe('429 m')
    expect(formatValue(line({ per90: null, total: null }), 'per90')).toBe('—')
    expect(formatRate(null, 'share')).toBe('—')
  })
})

describe('displayPercentile', () => {
  it('flips lower-is-better and marks style metrics neutral', () => {
    expect(displayPercentile({ pct: 91.5, direction: 'higher' })).toEqual({
      value: 91.5, flipped: false, neutral: false,
    }) // prettier-ignore
    expect(displayPercentile({ pct: 20, direction: 'lower' })?.value).toBe(80)
    expect(displayPercentile({ pct: 40, direction: 'none' })?.neutral).toBe(true)
    expect(displayPercentile({ pct: null, direction: 'higher' })).toBeNull()
  })
})

describe('groupByCategory', () => {
  it('orders categories and rows by display order', () => {
    const metrics = [
      { code: 'goals', category: 'Shooting', display_order: 0 },
      { code: 'xg', category: 'Shooting', display_order: 3 },
      { code: 'assists', category: 'Creating', display_order: 12 },
    ]
    const groups = groupByCategory(
      [{ metric: 'assists' }, { metric: 'xg' }, { metric: 'goals' }, { metric: 'new_thing' }],
      metrics,
    )
    expect(groups.map((g) => [g.category, g.lines.map((l) => l.metric)])).toEqual([
      ['Shooting', ['goals', 'xg']],
      ['Creating', ['assists']],
      ['Other', ['new_thing']],
    ])
  })
})
