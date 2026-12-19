import { keepPreviousData } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'

import { $api } from '../api/client'
import { ErrorNote, Loading } from '../components/Status'
import { StatTable } from '../pages/player/StatTable'
import type { StatView } from '../viewmodels/statLine'
import type { PanelContext } from './types'

/** The full stat table (slice 4b), as a panel. URL: `view=totals`. */
export function StatsPanel({ player, scope, minMinutes, against }: PanelContext) {
  const [params, setParams] = useSearchParams()
  const view: StatView = params.get('view') === 'totals' ? 'totals' : 'per90'
  const stats = $api.useQuery(
    'get',
    '/api/v1/players/{player_id}/stats',
    {
      params: {
        path: { player_id: player.id },
        query: { scope, min_minutes: minMinutes, against },
      },
    },
    { placeholderData: keepPreviousData },
  )
  const metrics = $api.useQuery('get', '/api/v1/metrics', {}, { staleTime: Infinity })
  if (stats.isError) return <ErrorNote error={stats.error} />
  if (metrics.isError) return <ErrorNote error={metrics.error} />
  if (!stats.data || !metrics.data) return <Loading label="Loading stats…" />
  const group = stats.data.group
  return (
    <StatTable
      lines={stats.data.stats}
      metrics={metrics.data.metrics}
      view={view}
      onView={(v) =>
        setParams((current) => {
          const next = new URLSearchParams(current)
          if (v === 'per90') next.delete('view')
          else next.set('view', v)
          return next
        })
      }
      playerMinutes={player.minutes}
      unrankedReason={group ? null : (stats.data.stats.find((l) => l.pct === null)?.reason ?? null)}
      group={group}
    />
  )
}
