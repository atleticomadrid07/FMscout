import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ChartClick, ClickAnchor } from '../charts/EChart'
import type { StatLine } from '../viewmodels/statLine'
import type { Metric } from '../viewmodels/templateSwaps'
import { ProfileChartPanel } from './ProfileChartPanel'
import type { PanelContext } from './types'

// ECharts needs a real layout engine. The stand-in shows the labels it was given and can be
// clicked like the first wedge.
vi.mock('../charts/EChart', () => ({
  EChart: (props: {
    option: { angleAxis?: { data: string[] } }
    label: string
    onClick: (click: ChartClick, anchor: ClickAnchor) => void
  }) => (
    <button
      aria-label={props.label}
      onClick={() =>
        props.onClick(
          { componentType: 'series', seriesType: 'bar', dataIndex: 0 },
          { getBoundingClientRect: () => document.body.getBoundingClientRect() },
        )
      }
    >
      {props.option.angleAxis?.data.join('|')}
    </button>
  ),
}))

const SCOPE = 'l_FIXT01.2025-2026'
const GROUP = { role: 'W', size: 65, min_minutes: 855, small_sample: false, stored: true }

function metric(code: string, label: string, extra: Partial<Metric> = {}): Metric {
  return {
    code, label, category: 'Shooting', display_order: 0, unit: 'count', kind: 'count',
    source: 'pitchapi_players', basis: 'per90', model: false, direction: 'higher', outcome: false,
    volume_of: null, applies_to: 'outfield', min_attempts: null, description: '', ...extra,
  } // prettier-ignore
}
const METRICS = [
  metric('npxg', 'Non-penalty xG', { display_order: 1 }),
  metric('shots', 'Shots', { display_order: 2 }),
  metric('goals', 'Goals', { display_order: 3, outcome: true }),
  metric('tackles', 'Tackles', { display_order: 4, category: 'Defending' }),
  metric('saves', 'Saves', { display_order: 5, category: 'Goalkeeping', applies_to: 'gk' }),
]
const PCT: Record<string, number> = { npxg: 88, shots: 93, goals: 71, tackles: 20 }

function line(code: string): StatLine {
  return {
    metric: code, label: METRICS.find((m) => m.code === code)!.label, kind: 'count',
    basis: 'per90', model: false, direction: 'higher', total: 7, attempts: null, per90: 0.3,
    rate: null, rate_scale: null, minutes: 2148, matches: 27, pct: PCT[code] ?? null,
    ranked_among: 65, reason: null,
  } // prettier-ignore
}

function template(role: string, label: string) {
  const sections = [{ name: 'Shooting', metrics: ['npxg', 'shots'] }]
  return { id: `builtin:${role}`, peer_role: role, label, builtin: true, size: 2, sections }
}

const RESPONSES: Record<string, (url: URL) => unknown> = {
  '/api/v1/templates': () => ({ templates: [template('W', 'Winger'), template('ST', 'Striker')] }),
  '/api/v1/metrics': () => ({ metrics: METRICS }),
  '/api/v1/players/p_1/template': (url) => ({
    group: GROUP,
    template: template(url.searchParams.get('template') === 'builtin:ST' ? 'ST' : 'W', 'Winger'),
    sections: [{ name: 'Shooting', rows: [line('npxg'), line('shots')] }],
  }),
  '/api/v1/players/p_1/stats': () => ({ group: GROUP, stats: Object.keys(PCT).map(line) }),
  '/api/v1/templates/check': (url) => ({
    findings: url.searchParams.get('metrics')?.split(',').includes('goals')
      ? [{ severity: 'warning', rule: 'outcome', metric: 'goals', message: 'Goals is an outcome' }]
      : [],
  }),
}

function Where() {
  const params = new URLSearchParams(useLocation().search)
  return <output data-testid="swap">{params.get('swap') ?? 'none'}</output>
}

function setup(search = '') {
  const requests: string[] = []
  vi.stubGlobal('fetch', async (request: Request) => {
    const url = new URL(request.url)
    requests.push(url.pathname)
    const body = RESPONSES[url.pathname]?.(url)
    return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
  })
  const player = {
    id: 'p_1',
    name: 'Test Winger',
    peer_role: 'W',
    primary_role: 'W',
  } as PanelContext['player']
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[`/players/p_1${search}`]}>
        <ProfileChartPanel
          player={player}
          scope={SCOPE}
          minMinutes={undefined}
          against={undefined}
        />
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), requests }
}

const chart = () => screen.findByRole('button', { name: /^Pizza chart/ })
const swap = () => screen.getByTestId('swap').textContent

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }) // prettier-ignore
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ProfileChartPanel', () => {
  it('without swaps asks only for the template', async () => {
    const { requests } = setup()
    expect((await chart()).textContent).toBe('Non-penalty xG\n88th|Shots\n93rd')
    expect(requests).not.toContain('/api/v1/players/p_1/stats')
    expect(requests).not.toContain('/api/v1/templates/check')
    expect(screen.queryByText('edited')).toBeNull()
  })

  it('swaps by keyboard from a chip: redraws, warns, keeps the focus, restores', async () => {
    const { user } = setup()
    await chart()
    await user.click(await screen.findByRole('button', { name: 'Edit stats' }))
    await user.click(screen.getByRole('button', { name: 'Non-penalty xG' }))
    const picker = await screen.findByRole('dialog', { name: 'Replace Non-penalty xG' })
    expect(within(picker).queryByRole('option', { name: /Saves/ })).toBeNull() // keepers only
    expect(within(picker).getByRole('option', { name: /Goals.*outcome/ })).toBeTruthy()
    await user.keyboard('goal{Enter}')

    await waitFor(async () => expect((await chart()).textContent).toBe('Goals\n71st|Shots\n93rd'))
    expect(swap()).toBe('npxg:goals')
    expect(await screen.findByText(/Goals is an outcome/)).toBeTruthy()
    const chip = screen.getByRole('button', { name: 'Goals' })
    await waitFor(() => expect(document.activeElement).toBe(chip))

    await user.keyboard('{Enter}')
    // The search box, not Restore, has the focus on a swapped slot too.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('combobox', { name: /Replace/ })),
    )
    await user.click(await screen.findByRole('button', { name: 'Restore Non-penalty xG' }))
    expect(swap()).toBe('none')
    expect(screen.queryByText(/Goals is an outcome/)).toBeNull()
  })

  it('opens from a click on the chart; a stat already on it can’t be picked', async () => {
    const { user } = setup()
    await user.click(await chart())
    const picker = await screen.findByRole('dialog', { name: 'Replace Non-penalty xG' })
    const shots = within(picker).getByRole('option', { name: /Shots.*on the chart/ })
    expect(shots.getAttribute('aria-disabled')).toBe('true')
    await user.click(shots)
    expect(swap()).toBe('none')
    await user.click(within(picker).getByRole('option', { name: 'Tackles' }))
    expect(swap()).toBe('npxg:tackles')
  })

  it('draws an edited chart straight from the URL, ignoring swaps that can’t work', async () => {
    const { requests } = setup('?swap=npxg:goals,shots:nope')
    expect((await chart()).textContent).toBe('Goals\n71st|Shots\n93rd')
    expect(requests).not.toContain('/api/v1/players/p_1/template')
  })

  it.each([
    ['Reset all', (user: ReturnType<typeof userEvent.setup>) =>
      user.click(screen.getByRole('button', { name: 'Reset all' }))],
    ['another template', (user: ReturnType<typeof userEvent.setup>) =>
      user.selectOptions(screen.getByRole('combobox', { name: 'Template' }), 'builtin:ST')],
  ])('%s clears the swaps', async (_, act) => {
    const { user } = setup('?swap=npxg:goals')
    await chart()
    await act(user)
    await waitFor(() => expect(swap()).toBe('none'))
    expect((await chart()).textContent).toContain('Non-penalty xG')
  }) // prettier-ignore
})
