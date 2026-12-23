import { OutputPanel } from './OutputPanel'
import { ProfileChartPanel } from './ProfileChartPanel'
import { ScatterPanel } from './ScatterPanel'
import { StatsPanel } from './StatsPanel'
import { StripsPanel } from './StripsPanel'
import type { PanelDef } from './types'

/** Every profile panel. Tabs list panel ids; custom layouts (4g) will too. */
export const PANELS = {
  'profile-chart': { title: 'Percentile profile', Component: ProfileChartPanel, size: 'wide' },
  output: { title: 'Output', Component: OutputPanel, size: 'narrow' },
  stats: { title: 'All stats', Component: StatsPanel, size: 'full' },
  strips: { title: 'Distribution', Component: StripsPanel, size: 'full' },
  scatter: { title: 'Scatter', Component: ScatterPanel, size: 'full' },
} satisfies Record<string, PanelDef>

export type PanelId = keyof typeof PANELS

/** The profile's tabs, in order. Form arrives in 4f. */
export const TABS: readonly { id: string; label: string; panels: readonly PanelId[] }[] = [
  { id: 'overview', label: 'Overview', panels: ['profile-chart', 'output'] },
  { id: 'stats', label: 'Stats', panels: ['stats'] },
  { id: 'charts', label: 'Charts', panels: ['strips'] },
  { id: 'scatter', label: 'Scatter', panels: ['scatter'] },
]
