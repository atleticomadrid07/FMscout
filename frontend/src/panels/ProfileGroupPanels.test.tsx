import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ChartClick } from '../charts/EChart'
import { ScatterPanel } from './ScatterPanel'
import { StripsPanel } from './StripsPanel'
import type { PanelContext } from './types'

// The stand-in chart lists its point names and clicks the point named in `data-click`.
vi.mock('../charts/EChart', () => ({
  EChart: (props: {
    label: string
    option: { series: { data: { name: string }[] }[] }
    onClick: (click: ChartClick) => void
  }) => {
    const names = props.option.series[0]!.data.map((d) => d.name)
    return (
      <div role="img" aria-label={props.label}>
        {names.map((name, i) => (
          <button
            key={i}
            onClick={() =>
              props.onClick({ componentType: 'series', seriesType: 'scatter', dataIndex: i })
            }
          >
            {name}
          </button>
        ))}
      </div>
    )
  },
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
  metric('npxg', 'Non-penalty xG'),
  metric('xa', 'xA'),
  metric('shots', 'Shots'),
  metric('dispossessed', 'Dispossessed', { direction: 'lower' }),
]
function template(role: string, label: string, codes: string[]) {
  return { id: `builtin:${role}`, peer_role: role, label, builtin: true, size: codes.length, sections: [{ name: 'Main', metrics: codes }] } // prettier-ignore
}
const VALUES: Record<string, Record<string, [number, number]>> = {
  p_a: { npxg: [0.5, 90], xa: [0.3, 80], shots: [3, 90], dispossessed: [2, 80] },
  p_b: { npxg: [0.1, 10], xa: [0.1, 20], shots: [1, 10], dispossessed: [0.5, 10] },
  p_me: { npxg: [0.3, 50], xa: [0.2, 50], shots: [2, 50], dispossessed: [1, 50] },
}
const NAMES: Record<string, string> = { p_a: 'Ann Able', p_b: 'Bob Bench', p_me: 'Me Myself' }

/** The W group: Ann, Bob and (unless he's ranked from outside) me. */
function groups(url: URL) {
  const role = url.pathname.split('/').pop()!
  const codes = url.searchParams.get('metrics')!.split(',')
  const ids = role === 'W' ? ['p_a', 'p_b', 'p_me'] : ['p_a', 'p_b']
  return {
    provenance: { source: 'pitchapi', scope: SCOPE, competition: 'L', season: '2025/2026', computed_at: null },
    group: { role, size: ids.length, min_minutes: 855, small_sample: true, stored: true },
    metrics: codes.map((code) => {
      const m = METRICS.find((x) => x.code === code)!
      return { metric: code, label: m.label, basis: 'per90', rate_scale: null, model: false, direction: m.direction, ranked_among: ids.length }
    }),
    sort: codes[0],
    players: ids.map((id) => ({
      id, name: NAMES[id], team: 'T', minutes: 2000,
      values: Object.fromEntries(codes.map((c) => {
        const [value, pct] = VALUES[id]![c]!
        return [c, { value, total: null, attempts: null, minutes: 2000, pct, reason: null }]
      })),
    })),
  } // prettier-ignore
}

const RESPONSES: Record<string, (url: URL) => unknown> = {
  '/api/v1/templates': () => ({
    templates: [
      template('W', 'Winger', ['npxg', 'shots', 'dispossessed']),
      template('ST', 'Striker', ['npxg', 'xa']),
    ],
  }),
  '/api/v1/metrics': () => ({ metrics: METRICS }),
  '/api/v1/players/p_me/stats': (url) => ({
    group: null,
    outside_group: url.searchParams.has('against'),
    missing: [],
    stats: Object.entries(VALUES.p_me!).map(([code, [value, pct]]) => ({
      metric: code, label: code, kind: 'count', basis: 'per90', model: false,
      direction: METRICS.find((m) => m.code === code)!.direction, total: null, attempts: null,
      per90: value, rate: null, rate_scale: null, minutes: 2000, matches: 20, pct,
      ranked_among: 3, reason: null,
    })),
  }), // prettier-ignore
}

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname + location.search}</output>
}

function setup(Panel: typeof ScatterPanel, search = '', context: Partial<PanelContext> = {}) {
  const requests: URL[] = []
  vi.stubGlobal('fetch', async (request: Request) => {
    const url = new URL(request.url)
    requests.push(url)
    const handler = url.pathname.startsWith('/api/v1/groups/') ? groups : RESPONSES[url.pathname]
    return new Response(JSON.stringify(handler?.(url)), {
      headers: { 'Content-Type': 'application/json' },
    })
  })
  const player = {
    id: 'p_me', name: 'Me Myself', peer_role: 'W', primary_role: 'W', minutes: 2000,
    teams: [{ name: 'Small', minutes: 100, matches: 2 }, { name: 'Big', minutes: 1900, matches: 20 }],
  } as PanelContext['player'] // prettier-ignore
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[`/players/p_me?s=${SCOPE}${search}`]}>
        <Routes>
          <Route
            path="/players/p_me"
            element={
              <Panel
                player={player}
                scope={SCOPE}
                minMinutes={undefined}
                against={undefined}
                {...context}
              />
            }
          />
          <Route path="/players/:id" element={<p>Another player</p>} />
        </Routes>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), requests }
}

const where = () => screen.getByTestId('where').textContent ?? ''
const charts = () => screen.findAllByRole('img', { name: /^Scatter of/ })

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }) // prettier-ignore
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ScatterPanel', () => {
  it('marks him among his group, named, and his own dot doesn’t navigate', async () => {
    const { user } = setup(ScatterPanel)
    const [chart] = await charts()
    expect(chart!.getAttribute('aria-label')).toMatch(/Named: .*Me Myself/)
    // Members first, him last (drawn on top), once.
    expect(within(chart!).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Ann Able', 'Bob Bench', 'Me Myself',
    ]) // prettier-ignore
    expect(screen.getByText(/Me Myself is the large dot\./)).toBeTruthy()
    await user.click(within(chart!).getByRole('button', { name: 'Me Myself' }))
    expect(where()).toMatch(/^\/players\/p_me/)
    await user.click(within(chart!).getByRole('button', { name: 'Ann Able' }))
    await waitFor(() => expect(where()).toBe(`/players/p_a?s=${SCOPE}`))
  })

  it('keeps added scatters in the URL, so a reload shows them again', async () => {
    const { user } = setup(ScatterPanel)
    await charts()
    await user.click(screen.getByRole('button', { name: 'Add scatter' }))
    await waitFor(() => expect(where()).toContain('plots=npxg%3Axa%2Cnpxg%3Ashots'))
    cleanup()
    setup(ScatterPanel, '&plots=npxg:xa,npxg:shots')
    await waitFor(async () => expect(await charts()).toHaveLength(2))
  })

  it('ranked against another position: hollow, not counted in that group', async () => {
    const { requests } = setup(ScatterPanel, '', { against: 'ST' })
    const [chart] = await charts()
    expect(chart!.getAttribute('aria-label')).toMatch(/^Scatter of 2 STs/) // him not counted
    expect(screen.getByText(/hollow: he isn’t in this group/)).toBeTruthy()
    expect(screen.getByText(/^2 of 2 STs/)).toBeTruthy()
    expect(requests.some((u) => u.pathname === '/api/v1/groups/ST')).toBe(true)
    expect(screen.getByRole('link', { name: 'All STs on the Groups page' }).getAttribute('href')).toBe(
      `/groups/ST?tab=scatter&s=${SCOPE}`,
    )
  }) // prettier-ignore

  it('without a position asks for a template', async () => {
    setup(ScatterPanel, '', { player: { id: 'p_me', name: 'Me', peer_role: null, primary_role: null, teams: [], minutes: 0 } as unknown as PanelContext['player'] }) // prettier-ignore
    expect(await screen.findByText(/no position group/)).toBeTruthy()
  })
})

describe('StripsPanel', () => {
  it('draws one strip per template stat with his percentile and value', async () => {
    const { requests } = setup(StripsPanel)
    const strips = await screen.findByRole('list', { name: /Me Myself among the Ws/ })
    const rows = within(strips).getAllByRole('listitem')
    expect(rows.map((r) => r.firstElementChild?.textContent)).toEqual([
      'Non-penalty xG50th · 0.30', 'Shots50th · 2.00', 'Dispossessed↓50th · 1.00',
    ]) // prettier-ignore
    const track = within(rows[2]!).getByRole('img')
    expect(track.getAttribute('aria-label')).toBe(
      'Dispossessed: 2 players from 2.00 (worst) to 0.50 (best); Me Myself 50th · 1.00.',
    )
    expect(requests.find((u) => u.pathname === '/api/v1/groups/W')?.searchParams.get('metrics')).toBe(
      'npxg,shots,dispossessed',
    )
  }) // prettier-ignore

  it('follows the Overview chart’s swaps', async () => {
    const { requests } = setup(StripsPanel, '&swap=shots:xa')
    await screen.findByRole('list', { name: /among the Ws/ })
    expect(requests.find((u) => u.pathname === '/api/v1/groups/W')?.searchParams.get('metrics')).toBe(
      'npxg,xa,dispossessed',
    )
    expect(screen.getByText(/Winger template \(edited\)/)).toBeTruthy()
  }) // prettier-ignore
})
