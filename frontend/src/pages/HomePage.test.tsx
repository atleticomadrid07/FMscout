import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { HomePage } from './HomePage'

const SCOPE = 'l_FIXT01.2025-2026'

vi.mock('./home/spotlight.json', () => ({
  default: {
    generated_at: '2026-12-24T17:00:00.000Z',
    provenance: { source: 'pitchapi', scope: 'l_FIXT01.2025-2026', competition: 'League', season: '2025/2026' },
    season: { matches: 380, ranked_players: 301, positions: 8 },
    players: [{
      id: 'p_1', name: 'Cal Striker', team: 'Town', image_url: null, minutes: 2000, matches: 25,
      position: { role: 'ST', label: 'Striker' }, group: { role: 'ST', size: 33, min_minutes: 855 },
      stats: [],
    }],
  },
})) // prettier-ignore

function setup() {
  const requests: string[] = []
  vi.stubGlobal('fetch', async (request: Request) => {
    requests.push(new URL(request.url).pathname)
    return new Response(
      JSON.stringify({ scopes: [{ key: SCOPE, season: '2025/2026', aggregated: true, is_current: true }] }),
      { headers: { 'Content-Type': 'application/json' } },
    )
  }) // prettier-ignore
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return requests
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('HomePage', () => {
  it('HomePage_Snapshot_ShowsSeasonNumbersAndSpotlight', () => {
    setup()
    // The count-up is decorative; the accessible text has the real value from the start.
    expect(screen.getByText('380', { selector: '.visually-hidden' })).toBeTruthy()
    expect(screen.getByText('301', { selector: '.visually-hidden' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Cal Striker' })).toBeTruthy()
  })

  it('HomePage_Cards_LinkToPlayersAndGroups', async () => {
    setup()
    // The links gain the season once /scopes has loaded.
    await waitFor(() =>
      expect(screen.getByRole('link', { name: /Search players/ }).getAttribute('href')).toBe(
        `/players?s=${SCOPE}`,
      ),
    )
    expect(screen.getByRole('link', { name: /Browse groups/ }).getAttribute('href')).toBe(
      `/groups?s=${SCOPE}`,
    )
  })

  it('HomePage_Spotlight_MakesNoPlayerRequests', async () => {
    const requests = setup()
    await waitFor(() => expect(requests).toContain('/api/v1/scopes'))
    expect(requests.every((path) => path === '/api/v1/scopes')).toBe(true)
  })
})
