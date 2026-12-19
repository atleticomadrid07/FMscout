import { describe, expect, it } from 'vitest'

import type { Schemas } from '../api/client'
import { sixOrEightText } from './sixOrEight'

// Rule constants as in D-018 (14 m cut, 2 m partner gap, 5 starts); measurements made up.
function block(overrides: Partial<Schemas['SixOrEightOut']>): Schemas['SixOrEightOut'] {
  return {
    group: 'DM', method: 'depth', depth_m: 9.5, depth_starts: 20, partner_gap_m: null,
    partner_starts: 0, borderline: false, cut_m: 14, partner_gap_rule_m: 2, min_starts: 5,
    ...overrides,
  } // prettier-ignore
}

describe('sixOrEightText', () => {
  it('explains each method', () => {
    expect(sixOrEightText(block({})).headline).toBe('Grouped as a 6 (DM) by depth')
    expect(sixOrEightText(block({})).detail).toContain('9.5 m in front of his centre-backs')
    const partner = sixOrEightText(
      block({ group: 'CM', method: 'partner', depth_m: 12, partner_gap_m: 3.5, partner_starts: 9 }),
    )
    expect(partner.headline).toContain('an 8 (CM)')
    expect(partner.detail).toContain('by 3.5 m over 9 starts')
    const formation = sixOrEightText(block({ method: 'formation', depth_m: null, depth_starts: 0 }))
    expect(formation.detail).toContain('Fewer than 5')
  })
})
