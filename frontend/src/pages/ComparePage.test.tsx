import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ComparePage } from './ComparePage'

// A chart is drawn by ECharts (no layout in jsdom): stand in with its accessible label.
vi.mock('../charts/EChart', () => ({
  EChart: ({ label }: { label: string }) => <div role="img" aria-label={label} />,
}))

const SCOPE = 'l_FIXT01.2025-2026'
const SIZES: Record<string, number> = { W: 65, ST: 33 }

function template(role: string, label: string, metrics: string[]) {
  return { id: `builtin:${role}`, peer_role: role, label, builtin: true, size: metrics.length,
    sections: [{ name: 'Attack', metrics }] }
} // prettier-ignore
const TEMPLATES = [
  template('W', 'Winger', ['xa', 'npxg', 'sca']),
  template('ST', 'Striker', ['npxg', 'shots']),
]

function metric(code: string, label: string) {
  return { code, label, kind: 'count', basis: 'per90', model: false, direction: 'higher',
    applies_to: 'outfield', category: 'Attack', display_order: 1, description: label, unit: '' }
} // prettier-ignore
const METRICS = [
  metric('xa', 'xA'),
  metric('npxg', 'Non-penalty xG'),
  metric('shots', 'Shots'),
  metric('sca', 'Shot-creating actions'),
]

const PEOPLE: Record<string, { name: string; role: string }> = {
  p_1: { name: 'Test Winger', role: 'W' },
  p_2: { name: 'Test Striker', role: 'ST' },
  p_3: { name: 'Third Winger', role: 'W' },
  p_4: { name: 'Fourth Winger', role: 'W' },
}

function profile(id: string) {
  const who = PEOPLE[id]
  return { id, name: who?.name, image_url: null, peer_role: who?.role, teams: [{ name: 'Town', minutes: 900, matches: 10 }] }
} // prettier-ignore

/** /compare as the API answers it: each in his own group, or all against `against`. */
function compare(url: URL) {
  const against = url.searchParams.get('against')
  const codes = (url.searchParams.get('metrics') ?? '').split(',')
  const ids = (url.searchParams.get('players') ?? '').split(',')
  return {
    provenance: { source: 'pitchapi', scope: SCOPE, competition: 'League', season: '2025/2026', computed_at: null },
    template: null, against, min_minutes: 855, stored: true,
    metrics: codes.map((code) => ({ metric: code, label: code.toUpperCase(), basis: 'per90', rate_scale: null, model: false, direction: 'higher' })),
    players: ids.map((id, i) => {
      const role = against ?? PEOPLE[id]?.role ?? 'W'
      return {
        id, name: PEOPLE[id]?.name, team: 'Town', minutes: 900, peer_role: PEOPLE[id]?.role,
        group: { role, size: SIZES[role], min_minutes: 855, small_sample: false, stored: true },
        outside_group: role !== PEOPLE[id]?.role,
        values: Object.fromEntries(codes.map((c) => [c, { value: 0.5 + i, total: null, attempts: null, minutes: 900, pct: 50 + i * 10, ranked_among: 30, reason: null }])),
      }
    }),
  }
} // prettier-ignore

const RESPONSES: Record<string, (url: URL) => [number, unknown]> = {
  '/api/v1/scopes': () => [200, { scopes: [{ key: SCOPE, season: '2025/2026', aggregated: true, is_current: true, min_minutes: 855 }] }],
  '/api/v1/templates': () => [200, { templates: TEMPLATES }],
  '/api/v1/metrics': () => [200, { metrics: METRICS }],
  '/api/v1/compare': (url) => [200, compare(url)],
} // prettier-ignore

function Where() {
  return <output data-testid="where">{useLocation().search}</output>
}

function setup(search: string) {
  const asked: URL[] = []
  vi.stubGlobal('fetch', async (request: Request) => {
    const url = new URL(request.url)
    asked.push(url)
    const player = /^\/api\/v1\/players\/([^/]+)$/.exec(url.pathname)?.[1]
    const [status, body] = player
      ? PEOPLE[player]
        ? [200, profile(player)]
        : [404, { error: { code: 'PLAYER_NOT_IN_SCOPE', message: `${player} didn't play` } }]
      : (RESPONSES[url.pathname]?.(url) ?? [404, {}])
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[`/compare?s=${SCOPE}&${search}`]}>
        <Routes>
          <Route path="/compare" element={<ComparePage />} />
        </Routes>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  /** The last /compare request's parameters. */
  const lastCompare = () =>
    asked.filter((u) => u.pathname === '/api/v1/compare').at(-1)?.searchParams
  return { user: userEvent.setup(), asked, lastCompare }
}

const param = (name: string) =>
  new URLSearchParams(screen.getByTestId('where').textContent ?? '').get(name)
const table = () => screen.findByRole('table')

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ComparePage', () => {
  it('ComparePage_TwoPlayers_FirstPlayersTemplateEachInOwnGroup', async () => {
    const { lastCompare } = setup('players=p_1,p_2')
    const grid = await table()
    expect(lastCompare()?.get('players')).toBe('p_1,p_2')
    expect(lastCompare()?.get('metrics')).toBe('xa,npxg,sca') // the winger's template
    expect(lastCompare()?.get('against')).toBeNull()
    expect(within(grid).getByText('vs 65 Ws ≥ 855 min')).toBeTruthy()
    expect(within(grid).getByText('vs 33 STs ≥ 855 min')).toBeTruthy()
    expect(screen.getByRole('note').textContent).toMatch(/ranked within his own position/)
    // The second player's value is higher on every row: marked best.
    expect(within(grid).getAllByText('(best)')).toHaveLength(3)
  })

  it('ComparePage_RankedAgainst_SendsItAndFlagsTheOutsider', async () => {
    const { user, lastCompare } = setup('players=p_1,p_2')
    await table()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Ranked against' }), 'W')
    expect(param('against')).toBe('W')
    await waitFor(() => expect(lastCompare()?.get('against')).toBe('W'))
    expect(await screen.findByText('outside the W group')).toBeTruthy()
    expect(screen.getByRole('note').textContent).toMatch(/Test Striker isn’t one of them/)
  })

  it('ComparePage_UseHisTemplate_SwitchesTemplateAndDropsSwaps', async () => {
    const { user, lastCompare } = setup('players=p_1,p_2&swap=xa:shots')
    await table()
    expect(lastCompare()?.get('metrics')).toBe('shots,npxg,sca')
    await user.click(screen.getByRole('button', { name: 'Use his template' }))
    expect(param('tpl')).toBe('ST')
    expect(param('swap')).toBeNull()
    await waitFor(() => expect(lastCompare()?.get('metrics')).toBe('npxg,shots'))
  })

  it('ComparePage_UnknownPlayer_ShownAndLeftOutOfTheRequest', async () => {
    const { lastCompare } = setup('players=p_1,p_x,p_2')
    await table()
    expect(screen.getByText('Didn’t play this season (p_x)')).toBeTruthy()
    expect(lastCompare()?.get('players')).toBe('p_1,p_2')
  })

  it('ComparePage_OnePlayer_AsksForAnotherAndMakesNoCompareRequest', async () => {
    const { asked } = setup('players=p_1')
    expect(await screen.findByText('Add one more player to compare.')).toBeTruthy()
    expect(asked.some((u) => u.pathname === '/api/v1/compare')).toBe(false)
  })

  it('ComparePage_RemovePlayer_UpdatesTheUrl', async () => {
    const { user } = setup('players=p_1,p_2')
    await table()
    await user.click(screen.getByRole('button', { name: 'Remove Test Winger' }))
    expect(param('players')).toBe('p_2')
  })

  it('ComparePage_UpToThreePlayers_OneLayeredRadar', async () => {
    setup('players=p_1,p_2')
    await table()
    expect(screen.getAllByRole('img', { name: /^Radar of/ }).map((e) => e.getAttribute('aria-label'))).toEqual([
      'Radar of Test Winger, Test Striker on 3 stats',
    ])
  }) // prettier-ignore

  it('ComparePage_FourPlayers_OneRadarEach', async () => {
    setup('players=p_1,p_2,p_3,p_4')
    await table()
    expect(screen.getAllByRole('img', { name: /^Radar of/ })).toHaveLength(4)
    expect(screen.getByRole('heading', { name: 'Fourth Winger' })).toBeTruthy()
  })

  it('ComparePage_Bars_InTheUrlWithOutsiderMarked', async () => {
    const { user } = setup('players=p_1,p_2&against=W')
    await table()
    await user.click(screen.getByRole('radio', { name: 'Bars' }))
    expect(param('chart')).toBe('bars')
    expect(screen.queryByRole('img', { name: /^Radar of/ })).toBeNull()
    const bars = screen.getAllByRole('img', { name: /^Test Striker:/ })
    expect(bars).toHaveLength(3) // one per stat
    expect(bars[0]?.getAttribute('aria-label')).toBe(
      'Test Striker: 60th percentile, 1.50, ranked outside his position',
    )
  })
})
