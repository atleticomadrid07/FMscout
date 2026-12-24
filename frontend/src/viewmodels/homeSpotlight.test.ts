import { describe, expect, it } from 'vitest'

import {
  countUpValue,
  displayPct,
  readSnapshot,
  snapshotDate,
  statView,
  stepIndex,
  type Snapshot,
  type SpotlightStat,
} from './homeSpotlight'

const STAT: SpotlightStat = {
  metric: 'npxg',
  label: 'Non-penalty xG',
  kind: 'model',
  basis: 'per90',
  direction: 'higher',
  per90: 0.6789,
  rate: null,
  rate_scale: null,
  pct: 95.6,
  ranked_among: 33,
}

const SNAPSHOT: Snapshot = {
  generated_at: '2026-12-24T17:00:00.000Z',
  provenance: { source: 'pitchapi', scope: 'l_X.2025-2026', competition: 'League', season: '2025/2026' },
  season: { matches: 380, ranked_players: 301, positions: 8 },
  players: [
    {
      id: 'p_1',
      name: 'Cal Striker',
      team: 'Town',
      image_url: null,
      minutes: 2000,
      matches: 25,
      position: { role: 'ST', label: 'Striker' },
      group: { role: 'ST', size: 33, min_minutes: 855 },
      stats: [STAT],
    },
  ],
} // prettier-ignore

describe('readSnapshot', () => {
  it('readSnapshot_ValidFile_ReturnsIt', () => {
    expect(readSnapshot(structuredClone(SNAPSHOT))).toEqual(SNAPSHOT)
  })

  it.each([
    ['not an object', 'x'],
    ['no players', { ...SNAPSHOT, players: undefined }],
    ['a null percentile', { ...SNAPSHOT, players: [{ ...SNAPSHOT.players[0], stats: [{ ...STAT, pct: null }] }] }],
    ['an unknown basis', { ...SNAPSHOT, players: [{ ...SNAPSHOT.players[0], stats: [{ ...STAT, basis: 'total' }] }] }],
    ['no group', { ...SNAPSHOT, players: [{ ...SNAPSHOT.players[0], group: null }] }],
    ['a string count', { ...SNAPSHOT, season: { ...SNAPSHOT.season, matches: '380' } }],
  ])('readSnapshot_%s_ReturnsNull', (_name, raw) => {
    expect(readSnapshot(raw)).toBeNull()
  }) // prettier-ignore
})

describe('stats', () => {
  it.each([
    ['higher', 80, 80],
    ['lower', 80, 20],
    ['none', 80, 80],
  ] as const)('displayPct_%s_FlipsOnlyLowerIsBetter', (direction, pct, shown) => {
    expect(displayPct({ direction, pct })).toBe(shown)
  })

  it('statView_Per90_FormatsValueAndRank', () => {
    expect(statView(STAT)).toEqual({
      label: 'Non-penalty xG',
      value: '0.68',
      unit: 'per 90',
      pct: 95.6,
      rank: '96th',
    })
  })

  it('statView_ShareRate_ShowsPercentWithoutUnit', () => {
    const view = statView({ ...STAT, basis: 'rate', per90: null, rate: 0.873, rate_scale: 'share' })
    expect([view.value, view.unit]).toEqual(['87.3%', ''])
  })

  it('statView_LowerIsBetter_RanksTheFlippedPercentile', () => {
    expect(statView({ ...STAT, direction: 'lower', pct: 10 }).rank).toBe('90th')
  })
})

describe('rotation and counting', () => {
  it.each([
    [0, 3, 1, 1],
    [2, 3, 1, 0],
    [0, 3, -1, 2],
    [0, 0, 1, 0],
  ] as const)('stepIndex_%i_of_%i_step_%i_Is_%i', (index, count, step, next) => {
    expect(stepIndex(index, count, step)).toBe(next)
  })

  it.each([
    [-1, 0],
    [0, 0],
    [0.5, 88],
    [1, 100],
    [2, 100],
  ])('countUpValue_AtT%s_Is%i', (t, shown) => {
    expect(countUpValue(100, t)).toBe(shown)
  })

  it('snapshotDate_IsoAndJunk_FormatsOrPassesThrough', () => {
    expect(snapshotDate('2026-12-24T17:00:00.000Z')).toBe('24 Dec 2026')
    expect(snapshotDate('soon')).toBe('soon')
  })
})
