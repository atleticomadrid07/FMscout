import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Snapshot, SpotlightPlayer } from '../../viewmodels/homeSpotlight'
import { Spotlight } from './Spotlight'

function player(id: string, name: string): SpotlightPlayer {
  return {
    id, name, team: 'Town', image_url: null, minutes: 2000, matches: 25,
    position: { role: 'ST', label: 'Striker' },
    group: { role: 'ST', size: 33, min_minutes: 855 },
    stats: [{
      metric: 'npxg', label: 'Non-penalty xG', kind: 'model', basis: 'per90', direction: 'higher',
      per90: 0.5, rate: null, rate_scale: null, pct: 90, ranked_among: 33,
    }],
  }
} // prettier-ignore

const SNAPSHOT: Snapshot = {
  generated_at: '2026-12-24T17:00:00.000Z',
  provenance: { source: 'pitchapi', scope: 'l_X.2025-2026', competition: 'League', season: '2025/2026' },
  season: { matches: 380, ranked_players: 301, positions: 8 },
  players: [player('p_1', 'Cal Striker'), player('p_2', 'Gus Ten'), player('p_3', 'Ada Keeper')],
} // prettier-ignore

function reduceMotion(on: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: on && query.includes('reduce'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

function setup(snapshot = SNAPSHOT) {
  render(
    <MemoryRouter>
      <Spotlight snapshot={snapshot} />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

const shown = () => screen.getByRole('heading', { level: 3 }).textContent
const region = () => screen.getByRole('region', { name: 'Player spotlight' })
const progress = () => region().querySelector<HTMLElement>('[aria-current="true"] span')
const live = () => region().querySelector('[aria-live]')

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Spotlight', () => {
  it('Spotlight_FirstPlayer_ShowsStatsSourceAndScopedLink', () => {
    setup()
    expect(shown()).toBe('Cal Striker')
    expect(screen.getByText('0.50')).toBeTruthy()
    expect(screen.getByText('90th')).toBeTruthy()
    expect(screen.getByText(/Percentiles among 33 STs with at least 855 minutes/)).toBeTruthy()
    expect(
      screen.getByText(/League 2025\/2026 · source: PitchAPI · snapshot 24 Dec 2026/),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: /Open full profile/ }).getAttribute('href')).toBe(
      '/players/p_1?s=l_X.2025-2026',
    )
  })

  it('Spotlight_ArrowsAndDots_MoveAndWrap', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Next player' }))
    expect(shown()).toBe('Gus Ten')
    await user.click(screen.getByRole('button', { name: 'Previous player' }))
    await user.click(screen.getByRole('button', { name: 'Previous player' }))
    expect(shown()).toBe('Ada Keeper')
    await user.click(screen.getByRole('button', { name: 'Show Cal Striker' }))
    expect(shown()).toBe('Cal Striker')
  })

  it('Spotlight_ProgressEnds_AdvancesToNextPlayer', () => {
    setup()
    expect(progress()?.style.animationPlayState).toBe('running')
    expect(live()?.getAttribute('aria-live')).toBe('off')
    // jsdom has no AnimationEvent, so React listens for the prefixed name there.
    fireEvent(progress()!, new Event('webkitAnimationEnd', { bubbles: true }))
    expect(shown()).toBe('Gus Ten')
  })

  it('Spotlight_HoverOrPauseButton_StopsRotationAndAnnounces', async () => {
    const user = setup()
    await user.hover(region())
    expect(progress()?.style.animationPlayState).toBe('paused')
    expect(live()?.getAttribute('aria-live')).toBe('polite')
    await user.unhover(region())
    expect(progress()?.style.animationPlayState).toBe('running')

    await user.click(screen.getByRole('button', { name: 'Pause' }))
    await user.unhover(region())
    expect(screen.getByRole('button', { name: 'Play' }).getAttribute('aria-pressed')).toBe('true')
    expect(progress()?.style.animationPlayState).toBe('paused')
  })

  it('Spotlight_ReducedMotion_NoAutoplayButStillNavigable', async () => {
    reduceMotion(true)
    const user = setup()
    expect(progress()).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull()
    expect(live()?.getAttribute('aria-live')).toBe('polite')
    await user.click(screen.getByRole('button', { name: 'Next player' }))
    expect(shown()).toBe('Gus Ten')
  })

  it('Spotlight_OnePlayer_NoControls', () => {
    setup({ ...SNAPSHOT, players: [player('p_1', 'Cal Striker')] })
    expect(shown()).toBe('Cal Striker')
    expect(screen.queryByRole('button')).toBeNull()
  })
})
