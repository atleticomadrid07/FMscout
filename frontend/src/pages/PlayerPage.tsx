import { keepPreviousData } from '@tanstack/react-query'
import { useParams, useSearchParams } from 'react-router'

import { $api } from '../api/client'
import { GroupBadge } from '../components/Badges'
import { ErrorNote, Loading } from '../components/Status'
import { useScope } from '../state/scope'
import type { StatView } from '../viewmodels/statLine'
import styles from './player/Player.module.css'
import { CoverageNotes } from './player/CoverageNotes'
import { PlayerFacts, PlayerHeader } from './player/PlayerHeader'
import { SixOrEight } from './player/SixOrEight'
import { StatTable } from './player/StatTable'
import { MIN_THRESHOLD, ThresholdControl } from './player/ThresholdControl'

/** Player page: card, 6/8 block, coverage, and every stat with its percentile. The URL keeps
 * the season (`s`), the view (`view=totals`) and a custom group threshold (`min`). */
export function PlayerPage() {
  const { id = '' } = useParams()
  const { key, scope } = useScope()
  const [params, setParams] = useSearchParams()
  const view: StatView = params.get('view') === 'totals' ? 'totals' : 'per90'
  const minParam = Number(params.get('min'))
  const minMinutes = Number.isInteger(minParam) && minParam >= MIN_THRESHOLD ? minParam : undefined
  const ready = key !== undefined && id !== ''

  const player = $api.useQuery(
    'get',
    '/api/v1/players/{player_id}',
    { params: { path: { player_id: id }, query: { scope: key ?? '' } } },
    { enabled: ready },
  )
  const stats = $api.useQuery(
    'get',
    '/api/v1/players/{player_id}/stats',
    {
      params: {
        path: { player_id: id },
        query: { scope: key ?? '', min_minutes: minMinutes },
      },
    },
    { enabled: ready, placeholderData: keepPreviousData },
  )
  const metrics = $api.useQuery('get', '/api/v1/metrics', {}, { staleTime: Infinity })

  function setParam(name: string, value: string | null) {
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (value === null) next.delete(name)
      else next.set(name, value)
      return next
    })
  }

  if (!ready || player.isPending) return <Loading />
  if (player.isError) return <ErrorNote error={player.error} />
  const p = player.data
  const storedMin = scope?.min_minutes ?? null
  const group = stats.data?.group ?? null

  return (
    <div className={styles.page}>
      <PlayerHeader player={p} />
      <CoverageNotes player={p} />
      <PlayerFacts player={p} />
      {p.six_or_eight && <SixOrEight block={p.six_or_eight} />}

      {p.peer_role && (
        <section className={styles.card} aria-label="Percentile group">
          <div className={styles.rowBetween}>
            <p className={styles.groupLine}>
              Percentiles vs{' '}
              {group ? (
                <GroupBadge group={group} />
              ) : (
                <span className={styles.muted}>no group</span>
              )}
            </p>
            <ThresholdControl
              key={minMinutes ?? 'stored'}
              current={minMinutes ?? storedMin ?? MIN_THRESHOLD}
              stored={storedMin}
              onChange={(m) => setParam('min', m === null ? null : String(m))}
            />
          </div>
        </section>
      )}

      {stats.isError && <ErrorNote error={stats.error} />}
      {stats.isPending && <Loading label="Loading stats…" />}
      {stats.data && metrics.data && (
        <StatTable
          lines={stats.data.stats}
          metrics={metrics.data.metrics}
          view={view}
          onView={(v) => setParam('view', v === 'per90' ? null : v)}
          playerMinutes={p.minutes}
          unrankedReason={
            group ? null : (stats.data.stats.find((l) => l.pct === null)?.reason ?? null)
          }
          group={group}
        />
      )}

      <footer className={styles.provenance}>
        Source: {p.provenance.source === 'pitchapi' ? 'PitchAPI' : p.provenance.source} ·{' '}
        {p.provenance.competition} {p.provenance.season} · {p.minutes.toLocaleString('en-GB')} min
        in {p.matches} matches · aggregated{' '}
        {p.provenance.computed_at
          ? new Date(p.provenance.computed_at).toLocaleDateString(undefined, {
              dateStyle: 'medium',
            })
          : 'never'}
      </footer>
    </div>
  )
}
