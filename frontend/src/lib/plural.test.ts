import { describe, expect, it } from 'vitest'
import { plural } from './plural'

describe('plural', () => {
  it('uses the singular only for one', () => {
    expect(plural(1, 'match', 'matches')).toBe('1 match')
    expect(plural(0, 'match', 'matches')).toBe('0 matches')
    expect(plural(2, 'rated match', 'rated matches')).toBe('2 rated matches')
    expect(plural(3, 'start')).toBe('3 starts')
  })
})
