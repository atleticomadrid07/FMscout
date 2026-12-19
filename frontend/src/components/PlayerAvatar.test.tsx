import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { initials } from '../lib/initials'
import { PlayerAvatar } from './PlayerAvatar'

afterEach(cleanup)

// A local data URI: the test never loads a real photo.
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACw='

describe('PlayerAvatar', () => {
  it('shows the photo, and initials if it fails to load', () => {
    const { container } = render(<PlayerAvatar name="Cal Striker" imageUrl={PIXEL} />)
    const img = container.querySelector('img')
    expect(img?.getAttribute('src')).toBe(PIXEL)
    fireEvent.error(img as HTMLImageElement)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('CS')).toBeTruthy()
  })

  it('uses initials when there is no photo', () => {
    render(<PlayerAvatar name="Rodri" imageUrl={null} />)
    expect(screen.getByText('R')).toBeTruthy()
    expect(initials('Jean-Philippe Mateta')).toBe('JM')
  })
})
