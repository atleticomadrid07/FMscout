import { describe, expect, it } from 'vitest'

import { ordinal } from './ordinal'

describe('ordinal', () => {
  it('uses English suffixes, with 11th–13th as exceptions', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 95, 100, 111].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '95th',
      '100th', '111th',
    ]) // prettier-ignore
  })
})
