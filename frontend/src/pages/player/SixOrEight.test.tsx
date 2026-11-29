import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import type { Schemas } from '../../api/client'
import { SixOrEight } from './SixOrEight'

// D-018's rule constants with a made-up measurement (the fixture season has no central mids).
const BLOCK: Schemas['SixOrEightOut'] = {
  group: 'DM', method: 'depth', depth_m: 13.4, depth_starts: 12, partner_gap_m: null,
  partner_starts: 0, borderline: true, cut_m: 14, partner_gap_rule_m: 2, min_starts: 5,
} // prettier-ignore

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('SixOrEight', () => {
  it('shows the group always and lets the depth details be hidden, remembered', async () => {
    const user = userEvent.setup()
    render(<SixOrEight block={BLOCK} />)
    expect(screen.getByText(/Grouped as a 6 \(DM\) by depth/)).toBeTruthy()
    expect(screen.getByText('borderline')).toBeTruthy()
    expect(screen.getByText(/13\.4 m in front of his centre-backs/)).toBeTruthy()

    await user.click(screen.getByLabelText('Show depth details'))
    expect(screen.queryByText(/13\.4 m in front/)).toBeNull()
    expect(screen.getByText(/Grouped as a 6 \(DM\)/)).toBeTruthy()
    expect(window.localStorage.getItem('scout.showDepth')).toBe('false')

    cleanup()
    render(<SixOrEight block={BLOCK} />)
    expect(screen.queryByText(/13\.4 m in front/)).toBeNull() // remembered
  })
})
