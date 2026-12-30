import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PlayerPage } from './PlayerPage'

vi.mock('../charts/EChart', () => ({ EChart: () => null }))

const SCOPE = 'l_FIXT01.2025-2026'
const SIZES: Record<string, number> = { ST: 33, W: 65 }

function group(role: string) {
  return { role, size: SIZES[role], min_minutes: 855, small_sample: false, stored: true }
}
function template(role: string, label: string) {
  return { id: `builtin:${role}`, peer_role: role, label, builtin: true, size: 0, sections: [] }
}
/** A striker; the API ranks him against `against` if it's sent. */
function ranked(url: URL) {
  const against = url.searchParams.get('against')
  return { group: group(against ?? 'ST'), outside_group: against !== null, stats: [], missing: [] }
}

const RESPONSES: Record<string, (url: URL) => unknown> = {
  '/api/v1/scopes': () => ({
    scopes: [{ key: SCOPE, season: '2025/2026', aggregated: true, is_current: true, min_minutes: 855 }],
  }),
  '/api/v1/templates': () => ({
    templates: [template('GK', 'Goalkeeper'), template('W', 'Winger'), template('ST', 'Striker')],
  }),
  '/api/v1/metrics': () => ({ metrics: [] }),
  '/api/v1/players/p_1': () => ({
    id: 'p_1', name: 'Test Striker', image_url: null, country_code: null, teams: [],
    minutes: 2000, matches: 25, starts: 25, starts_by_role: [], primary_role: 'ST',
    peer_role: 'ST', role_source: 'starts', six_or_eight: null, group: group('ST'),
    rating: { average: 7, rated_matches: 25 }, not_ranked_reason: null,
    coverage: { matches: 25, without_advanced: 0, without_heatmap: 0 },
    provenance: { source: 'pitchapi', competition: 'League', season: '2025/2026', computed_at: null },
  }),
  '/api/v1/players/p_1/stats': ranked,
  '/api/v1/players/p_1/template': (url) => ({
    ...ranked(url), template: template('W', 'Winger'), sections: [],
  }),
} // prettier-ignore

function Where() {
  return <output data-testid="where">{useLocation().search}</output>
}

function setup(search = '') {
  const requests: URL[] = []
  vi.stubGlobal('fetch', async (request: Request) => {
    const url = new URL(request.url)
    requests.push(url)
    return new Response(JSON.stringify(RESPONSES[url.pathname]?.(url)), {
      headers: { 'Content-Type': 'application/json' },
    })
  })
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[`/players/p_1${search}`]}>
        <Routes>
          <Route path="/players/:id" element={<PlayerPage />} />
        </Routes>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  /** The `against` values of the percentile requests made since the last call. */
  const groupsAsked = () => {
    const asked = requests.splice(0).filter((u) => /\/(stats|template)$/.test(u.pathname))
    return [...new Set(asked.map((u) => u.searchParams.get('against')))]
  }
  return { user: userEvent.setup(), groupsAsked }
}

const param = (name: string) =>
  new URLSearchParams(screen.getByTestId('where').textContent ?? '').get(name)
const against = () => screen.findByRole<HTMLSelectElement>('combobox', { name: 'Ranked against' })
const templateMenu = () => screen.findByRole('combobox', { name: 'Template' })
const profile = () => screen.getByRole('region', { name: 'Player' })

beforeEach(() => vi.stubGlobal('scrollTo', () => {}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('who he is ranked against', () => {
  it('his own group by default; keepers are never offered', async () => {
    const { groupsAsked } = setup()
    expect((await against()).value).toBe('ST')
    await within(profile()).findByText(/33 players with/)
    expect(groupsAsked()).toEqual([null])
    for (const menu of [await against(), await templateMenu()]) {
      await within(menu).findByRole('option', { name: /Winger/ })
      expect(within(menu).queryByRole('option', { name: /Goalkeeper/ })).toBeNull()
    }
  })

  it('a template brings its group to the whole profile, and can be overridden', async () => {
    const { user, groupsAsked } = setup()
    await within(await templateMenu()).findByRole('option', { name: /Winger/ })
    groupsAsked()

    await user.selectOptions(await templateMenu(), 'builtin:W')
    await within(profile()).findByText(/65 players with/)
    expect(within(profile()).getByText('outside his position')).toBeTruthy()
    expect((await against()).value).toBe('W')
    await user.click(screen.getByRole('tab', { name: 'Stats' }))
    await screen.findByText('Percentile vs 65 Ws')
    expect(groupsAsked()).toEqual(['W'])
    expect(param('against')).toBeNull() // implied by the template

    await user.selectOptions(await against(), 'ST')
    await screen.findByText('Percentile vs 33 STs')
    expect(param('against')).toBe('ST')
    expect(param('tpl')).toBe('builtin:W')
    expect(within(profile()).queryByText('outside his position')).toBeNull()
  })

  it('choosing another template lets the group follow it again', async () => {
    const { user } = setup('?tpl=builtin:W&against=ST')
    expect((await against()).value).toBe('ST')
    await user.selectOptions(await templateMenu(), 'builtin:ST')
    await waitFor(() => expect(param('tpl')).toBeNull())
    expect(param('against')).toBeNull()
  })

  it('ignores a keeper group in the URL', async () => {
    const { groupsAsked } = setup('?tpl=builtin:GK&against=GK')
    expect((await against()).value).toBe('ST')
    await within(profile()).findByText(/33 players with/)
    expect(groupsAsked()).toEqual([null])
  })
})

describe('the Compare link', () => {
  it('PlayerPage_CompareLink_StartsACompareWithHim', async () => {
    setup()
    const header = await screen.findByRole('region', { name: 'Player' })
    const link = within(header).getByRole('link', { name: 'Compare' })
    expect(link.getAttribute('href')).toBe(`/compare?players=p_1&s=${SCOPE}`)
  })
})
