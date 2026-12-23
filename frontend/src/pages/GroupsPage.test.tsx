import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ChartClick } from '../charts/EChart'
import { GroupsPage } from './GroupsPage'

// ECharts needs a real layout engine. The stand-in is a button named like the chart that
// clicks the first dot.
vi.mock('../charts/EChart', () => ({
  EChart: (props: { label: string; onClick: (click: ChartClick) => void }) => (
    <button
      aria-label={props.label}
      onClick={() =>
        props.onClick({ componentType: 'series', seriesType: 'scatter', dataIndex: 0 })
      }
    />
  ),
}))

const SCOPE = 'l_FIXT01.2025-2026'

function metric(code: string, label: string, extra: Record<string, unknown> = {}) {
  return {
    code, label, category: 'Shooting', display_order: 0, unit: 'count', kind: 'count',
    source: 'pitchapi_players', basis: 'per90', model: false, direction: 'higher', outcome: false,
    volume_of: null, applies_to: 'outfield', min_attempts: null, description: '', ...extra,
  } // prettier-ignore
}
const METRICS = [
  metric('npxg', 'Non-penalty xG', { display_order: 1, model: true }),
  metric('shots', 'Shots', { display_order: 2 }),
  metric('xa', 'xA', { display_order: 3, category: 'Creation' }),
  metric('dispossessed', 'Dispossessed', { display_order: 4, category: 'Security', direction: 'lower' }),
  metric('saves', 'Saves', { display_order: 5, category: 'Goalkeeping', applies_to: 'gk' }),
] // prettier-ignore

function template(role: string, label: string, codes: string[]) {
  const sections = [{ name: 'Main', metrics: codes }]
  return { id: `builtin:${role}`, peer_role: role, label, builtin: true, size: 0, sections }
}

/** Value and percentile per player per metric; Brooks leads on everything but losing the ball. */
const TABLE: Record<string, Record<string, [number, number]>> = {
  p_brooks: { npxg: [0.5, 98], shots: [3.1, 95], xa: [0.3, 92], dispossessed: [2.0, 80] },
  p_mbeumo: { npxg: [0.4, 90], shots: [2.5, 85], xa: [0.25, 88], dispossessed: [0.5, 5] },
  p_bench: { npxg: [0.1, 10], shots: [0.9, 12], xa: [0.05, 8], dispossessed: [1.0, 40] },
}
const NAMES: Record<string, string> = { p_brooks: 'David Brooks', p_mbeumo: 'Bryan Mbeumo', p_bench: 'Bench Player' } // prettier-ignore

function groups(url: URL) {
  const role = url.pathname.split('/').pop()!
  const codes = url.searchParams.get('metrics')!.split(',')
  const sort = url.searchParams.get('sort') ?? codes[0]!
  const min = Number(url.searchParams.get('min_minutes') ?? 855)
  const ids = Object.keys(TABLE).sort((a, b) => TABLE[b]![sort]![0] - TABLE[a]![sort]![0])
  return {
    provenance: { source: 'pitchapi', scope: SCOPE, competition: 'League', season: '2025/2026', computed_at: null },
    group: { role, size: ids.length, min_minutes: min, small_sample: true, stored: min === 855 },
    metrics: codes.map((code) => {
      const m = METRICS.find((x) => x.code === code)!
      return { metric: code, label: m.label, basis: 'per90', rate_scale: null, model: m.model, direction: m.direction, ranked_among: 3 }
    }),
    sort,
    players: ids.map((id) => ({
      id, name: NAMES[id], team: 'Team', minutes: 2000,
      values: Object.fromEntries(codes.map((code) => {
        const [value, pct] = TABLE[id]![code]!
        return [code, { value, total: null, attempts: null, minutes: 2000, pct, reason: null }]
      })),
    })),
  } // prettier-ignore
}

const RESPONSES: Record<string, (url: URL) => unknown> = {
  '/api/v1/scopes': () => ({
    scopes: [{ key: SCOPE, season: '2025/2026', aggregated: true, is_current: true, min_minutes: 855,
      peer_groups: [{ role: 'W', size: 65 }, { role: 'ST', size: 33 }] }],
  }),
  '/api/v1/templates': () => ({
    templates: [
      template('GK', 'Goalkeeper', ['saves']),
      template('W', 'Winger', ['npxg', 'shots', 'dispossessed']),
      template('ST', 'Striker', ['npxg', 'xa']),
    ],
  }),
  '/api/v1/metrics': () => ({ metrics: METRICS }),
} // prettier-ignore

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname + location.search}</output>
}

function setup(path: string) {
  const requests: URL[] = []
  vi.stubGlobal('fetch', async (request: Request) => {
    const url = new URL(request.url)
    requests.push(url)
    const handler = url.pathname.startsWith('/api/v1/groups/') ? groups : RESPONSES[url.pathname]
    return new Response(JSON.stringify(handler?.(url)), {
      headers: { 'Content-Type': 'application/json' },
    })
  })
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/groups" element={<GroupsPage />} />
          <Route path="/groups/:role" element={<GroupsPage />} />
          <Route path="/players/:id" element={<p>Player page</p>} />
        </Routes>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), requests }
}

const where = () => screen.getByTestId('where').textContent ?? ''
const groupRequests = (requests: URL[]) =>
  requests.filter((u) => u.pathname.startsWith('/api/v1/groups/'))
const bodyRows = () =>
  within(screen.getByRole('region', { name: 'Rankings' }))
    .getAllByRole('row')
    .slice(1)

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }) // prettier-ignore
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('GroupsPage', () => {
  it('without a position lists them all, with group sizes', async () => {
    setup(`/groups?s=${SCOPE}`)
    const link = await screen.findByRole('link', { name: /Winger.*65 players/ })
    expect(link.getAttribute('href')).toBe(`/groups/W?s=${SCOPE}`)
    expect(screen.queryByRole('alert')).toBeNull()
    // This mock scope has groups for W and ST only.
    expect(screen.getByRole('link', { name: /Striker.*33 players/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Goalkeeper.*no group this season/ })).toBeTruthy()
  })

  it('says so for an unknown position', async () => {
    setup(`/groups/XX?s=${SCOPE}`)
    expect((await screen.findByRole('alert')).textContent).toMatch(/no “XX” position/)
    expect(screen.getByRole('link', { name: /Striker/ })).toBeTruthy()
  })

  it('ranks on the template’s stats, best first, each value with its percentile', async () => {
    const { requests } = setup(`/groups/W?s=${SCOPE}`)
    await screen.findByRole('link', { name: 'David Brooks' })
    expect(bodyRows().map((r) => within(r).getByRole('link').textContent)).toEqual([
      'David Brooks', 'Bryan Mbeumo', 'Bench Player',
    ]) // prettier-ignore
    const request = groupRequests(requests)[0]!
    expect(request.pathname).toBe('/api/v1/groups/W')
    expect(request.searchParams.get('metrics')).toBe('npxg,shots,dispossessed')
    // Dispossessed is lower-is-better: Mbeumo's raw 5th shows as the 95th.
    expect(bodyRows()[1]!.textContent).toContain('0.5095th')
    expect(screen.getByRole('link', { name: 'David Brooks' }).getAttribute('href')).toBe(
      `/players/p_brooks?s=${SCOPE}`,
    )
    expect(screen.getByText(/W/, { selector: 'strong' })).toBeTruthy() // the group badge
  })

  it('sorts by a clicked column through the API, and puts it in the URL', async () => {
    const { user, requests } = setup(`/groups/W?s=${SCOPE}`)
    await screen.findByRole('link', { name: 'David Brooks' })
    await user.click(screen.getByRole('button', { name: /^Dispossessed/ }))
    await waitFor(() => expect(where()).toContain('sort=dispossessed'))
    expect(groupRequests(requests).at(-1)!.searchParams.get('sort')).toBe('dispossessed')
    const header = screen.getByRole('columnheader', { name: /Dispossessed/ })
    expect(header.getAttribute('aria-sort')).toBe('ascending')
  })

  it('swaps a column from the chips and drops a sort on the old one', async () => {
    const { user, requests } = setup(`/groups/W?s=${SCOPE}&sort=shots`)
    await screen.findByRole('link', { name: 'David Brooks' })
    await user.click(screen.getByRole('button', { name: 'Edit columns' }))
    await user.click(within(screen.getByRole('list', { name: 'Columns' })).getByRole('button', { name: 'Shots' }))
    const picker = await screen.findByRole('dialog', { name: 'Replace Shots' })
    expect(within(picker).queryByRole('option', { name: /Saves/ })).toBeNull()
    expect(within(picker).getByRole('option', { name: /Non-penalty xG.*in the table/ })).toBeTruthy()
    await user.click(within(picker).getByRole('option', { name: 'xA' }))
    await waitFor(() => expect(where()).toContain('swap=shots%3Axa'))
    expect(where()).not.toContain('sort=')
    expect(groupRequests(requests).at(-1)!.searchParams.get('metrics')).toBe('npxg,xa,dispossessed')
  }) // prettier-ignore

  it('a new position drops columns, sort and scatters, but keeps the tab and threshold', async () => {
    const { user } = setup(`/groups/W?s=${SCOPE}&tab=scatter&min=900&swap=shots:xa&sort=xa&plots=shots:xa`)
    await screen.findByRole('button', { name: /^Scatter of/ })
    await user.selectOptions(screen.getByRole('combobox', { name: 'Position' }), 'ST')
    await waitFor(() => expect(where()).toBe(`/groups/ST?tab=scatter&min=900&s=${SCOPE}`))
  }) // prettier-ignore

  it('shows the default scatter, adds and removes more, and opens a player from a dot', async () => {
    const { user, requests } = setup(`/groups/W?s=${SCOPE}&tab=scatter`)
    const chart = await screen.findByRole('button', { name: /^Scatter of 3 Ws: Non-penalty xG across, xA up/ })
    expect(chart.getAttribute('aria-label')).toMatch(/Named: .*David Brooks/)
    const scatterRequest = groupRequests(requests).find((u) => u.searchParams.get('metrics') === 'npxg,xa')
    expect(scatterRequest).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Add scatter' }))
    // The template's first pair not shown yet.
    await waitFor(() => expect(where()).toContain('plots=npxg%3Axa%2Cnpxg%3Ashots'))
    expect(await screen.findAllByRole('button', { name: /^Scatter of/ })).toHaveLength(2)

    await user.selectOptions(screen.getAllByRole('combobox', { name: 'Up (y)' })[1]!, 'dispossessed')
    await waitFor(() => expect(where()).toContain('plots=npxg%3Axa%2Cnpxg%3Adispossessed'))
    expect(await screen.findByRole('button', { name: /Dispossessed ↓ up/ })).toBeTruthy()

    await user.click(screen.getAllByRole('button', { name: 'Remove' })[1]!)
    await waitFor(() => expect(where()).not.toContain('plots='))
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull()

    await user.click(screen.getByRole('button', { name: /^Scatter of/ }))
    await waitFor(() => expect(where()).toBe(`/players/p_brooks?s=${SCOPE}`))
  }) // prettier-ignore

  it('ignores scatters in the URL that can’t work', async () => {
    setup(`/groups/W?s=${SCOPE}&tab=scatter&plots=npxg:saves,npxg:npxg`)
    expect(await screen.findAllByRole('button', { name: /^Scatter of/ })).toHaveLength(1)
    expect(screen.getByRole('button', { name: /Non-penalty xG across, xA up/ })).toBeTruthy()
  })

  it('stops adding at four scatters', async () => {
    setup(`/groups/W?s=${SCOPE}&tab=scatter&plots=npxg:xa,npxg:shots,shots:xa,xa:npxg`)
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Scatter of/ })).toHaveLength(4))
    expect((screen.getByRole('button', { name: 'Add scatter' }) as HTMLButtonElement).disabled).toBe(true)
  }) // prettier-ignore
})
