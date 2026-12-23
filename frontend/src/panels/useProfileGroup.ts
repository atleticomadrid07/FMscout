import { keepPreviousData } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'

import { $api } from '../api/client'
import type { FocusPlayer } from '../viewmodels/groupView'
import { chosenTemplate } from '../viewmodels/rankGroup'
import { parseSwaps, templateSlots, validSwaps, type Swaps } from '../viewmodels/templateSwaps'
import type { PanelContext } from './types'

const NO_SWAPS: Swaps = new Map()

/** What the Charts and Scatter tabs share with the rest of the profile (slice 4d-2): the group
 * he's ranked against (his own, or `against`), the stats of the chosen template with its swaps
 * (`tpl`, `swap`, as on the Overview chart), and his own stat lines. The lines come from the
 * Stats tab's request, so they're fetched once for all three tabs. */
export function useProfileGroup({ player, scope, minMinutes, against }: PanelContext) {
  const [params] = useSearchParams()
  const templates = $api.useQuery('get', '/api/v1/templates', {}, { staleTime: Infinity })
  const metrics = $api.useQuery('get', '/api/v1/metrics', {}, { staleTime: Infinity })
  const byCode = useMemo(
    () => new Map(metrics.data?.metrics.map((m) => [m.code, m])),
    [metrics.data],
  )
  const template = chosenTemplate(player, templates.data?.templates ?? [], params.get('tpl'))
  const swapParam = params.get('swap')
  const swaps = useMemo(
    () => (template ? validSwaps(parseSwaps(swapParam), template, byCode) : NO_SWAPS),
    [template, swapParam, byCode],
  )
  const codes = template ? templateSlots(template, swaps).map((s) => s.shown) : []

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
  const focus = useMemo<FocusPlayer | undefined>(() => {
    if (!stats.data) return undefined
    const team = [...player.teams].sort((a, b) => b.minutes - a.minutes)[0]?.name ?? ''
    return {
      id: player.id,
      name: player.name,
      team,
      minutes: player.minutes,
      lines: new Map(stats.data.stats.map((line) => [line.metric, line])),
    }
  }, [stats.data, player])

  return {
    /** The group's position, or null when he has none and no template picked one. */
    role: against ?? player.peer_role,
    template,
    edited: swaps.size > 0,
    codes,
    metrics: byCode,
    focus,
    /** Errors to show, and whether everything needed has arrived. */
    error: templates.error ?? metrics.error ?? stats.error,
    ready: templates.data !== undefined && metrics.data !== undefined && focus !== undefined,
  }
}
