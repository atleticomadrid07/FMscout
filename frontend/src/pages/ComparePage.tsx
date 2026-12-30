import { useQueries } from '@tanstack/react-query'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'

import { $api, errorCode, errorMessage } from '../api/client'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { SearchBox } from '../components/SearchBox'
import { ErrorNote, Loading } from '../components/Status'
import { useScope, withScope } from '../state/scope'
import { parseChart } from '../viewmodels/compareChart'
import {
  compareRows,
  compareTemplate,
  formatPlayers,
  MAX_PLAYERS,
  MIN_PLAYERS,
  parsePlayers,
  rankingNote,
  withoutPlayer,
  withPlayer,
} from '../viewmodels/compareView'
import { parseSwaps, templateSlots, validSwaps } from '../viewmodels/templateSwaps'
import { CompareCharts } from './compare/CompareCharts'
import styles from './compare/Compare.module.css'
import { CompareTable } from './compare/CompareTable'
import { MIN_THRESHOLD, ThresholdControl } from './player/ThresholdControl'

/** Why a player in the URL can't be shown (the API's 404 codes). */
const MISSING: Record<string, string> = {
  PLAYER_NOT_FOUND: 'Unknown player',
  PLAYER_NOT_IN_SCOPE: 'Didn’t play this season',
}

/** Compare 2–6 players (slice 4e-1, D-026) on one template's stats, each ranked in his own
 * position or everyone against one. The URL keeps the season (`s`), the players in the order
 * added (`players`), the template (`tpl`, default the first player's), swapped stats (`swap`),
 * the position everyone is ranked against (`against`), a custom threshold (`min`) and the chart
 * (`chart=bars`; default the radar). */
export function ComparePage() {
  const { key, scope } = useScope()
  const [params, setParams] = useSearchParams()
  const playersParam = params.get('players')
  const ids = useMemo(() => parsePlayers(playersParam), [playersParam])
  const minParam = Number(params.get('min'))
  const minMinutes = Number.isInteger(minParam) && minParam >= MIN_THRESHOLD ? minParam : undefined
  const swapParam = params.get('swap')

  const templates = $api.useQuery('get', '/api/v1/templates', {}, { staleTime: Infinity })
  const metrics = $api.useQuery('get', '/api/v1/metrics', {}, { staleTime: Infinity })
  // Each chip's player: the same request (and cache) as his profile, so a chip shows before
  // there are two players to compare.
  const people = useQueries({
    queries: ids.map((id) => ({
      ...$api.queryOptions('get', '/api/v1/players/{player_id}', {
        params: { path: { player_id: id }, query: { scope: key ?? '' } },
      }),
      enabled: key !== undefined,
    })),
  })

  const templateList = useMemo(() => templates.data?.templates ?? [], [templates.data])
  const byCode = useMemo(
    () => new Map(metrics.data?.metrics.map((m) => [m.code, m])),
    [metrics.data],
  )
  const firstFound = people.find((q) => q.data)?.data
  const template = compareTemplate(templateList, params.get('tpl'), firstFound?.peer_role)
  const swaps = useMemo(
    () => (template ? validSwaps(parseSwaps(swapParam), template, byCode) : new Map()),
    [template, swapParam, byCode],
  )
  const slots = useMemo(() => (template ? templateSlots(template, swaps) : []), [template, swaps])
  const codes = slots.map((s) => s.shown)
  const againstParam = params.get('against')
  const against = templateList.some((t) => t.peer_role === againstParam)
    ? (againstParam ?? undefined)
    : undefined

  // Only players the season has go to /compare: one unknown id would fail the whole request.
  const found = ids.filter((_, i) => people[i]?.isSuccess)
  const settled = people.every((q) => !q.isPending)
  const ready =
    key !== undefined &&
    template !== undefined &&
    settled &&
    found.length >= MIN_PLAYERS &&
    (!swapParam || !!metrics.data)
  const compare = $api.useQuery(
    'get',
    '/api/v1/compare',
    {
      params: {
        query: {
          scope: key ?? '',
          players: found.join(','),
          metrics: codes.join(','),
          against,
          min_minutes: minMinutes,
        },
      },
    },
    { enabled: ready },
  )

  // One set of rows for the charts and the table, so a number never differs between them.
  const rows = useMemo(
    () => (compare.data ? compareRows(compare.data, slots, byCode) : []),
    [compare.data, slots, byCode],
  )

  /** Several parameters at once: separate setParams calls in one event overwrite each other. */
  function update(changes: Record<string, string | null>) {
    setParams((current) => {
      const next = new URLSearchParams(current)
      for (const [name, value] of Object.entries(changes)) {
        if (value === null) next.delete(name)
        else next.set(name, value)
      }
      return next
    })
  }

  /** A new template: its own stats, so the swaps (made on the old one) go. */
  function chooseTemplate(role: string) {
    update({ tpl: role === firstFound?.peer_role ? null : role, swap: null })
  }

  if (key === undefined || templates.isPending) return <Loading />
  if (templates.isError) return <ErrorNote error={templates.error} />
  const storedMin = scope?.min_minutes ?? null
  const note = compare.data ? rankingNote(compare.data) : null

  return (
    <div className={styles.page}>
      <h1>Compare</h1>
      <p className={styles.intro}>
        Add {MIN_PLAYERS} to {MAX_PLAYERS} players to see them side by side on one template’s stats.
      </p>

      <ul className={styles.players} aria-label="Players compared">
        {ids.map((id, i) => {
          const query = people[i]
          const p = query?.data
          return (
            <li key={id} className={styles.player}>
              {p ? (
                <>
                  <PlayerAvatar name={p.name} imageUrl={p.image_url} size={36} />
                  <span>
                    <Link to={withScope(`/players/${p.id}`, key)}>{p.name}</Link>
                    <span className={styles.playerMeta}>
                      {mainTeam(p.teams) ?? 'No team'} · {p.peer_role ?? 'no position'}
                    </span>
                  </span>
                </>
              ) : query?.isError ? (
                <span className={styles.missing}>
                  {MISSING[errorCode(query.error) ?? ''] ?? errorMessage(query.error)} ({id})
                </span>
              ) : (
                <span className={styles.playerMeta}>Loading…</span>
              )}
              <span className={styles.playerActions}>
                {p?.peer_role && template && p.peer_role !== template.peer_role && (
                  <button
                    type="button"
                    className={styles.linkButton}
                    onClick={() => chooseTemplate(p.peer_role ?? '')}
                  >
                    Use his template
                  </button>
                )}
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Remove ${p?.name ?? id}`}
                  onClick={() => update({ players: formatPlayers(withoutPlayer(ids, id)) })}
                >
                  ×
                </button>
              </span>
            </li>
          )
        })}
      </ul>
      <div className={styles.picker}>
        <SearchBox
          scope={key}
          label="Add a player"
          placeholder={
            ids.length >= MAX_PLAYERS ? `${MAX_PLAYERS} players at most` : 'Add a player…'
          }
          disabled={ids.length >= MAX_PLAYERS}
          exclude={new Set(ids)}
          onPick={(hit) => update({ players: formatPlayers(withPlayer(ids, hit.id)) })}
        />
      </div>

      {ids.length > 0 && (
        <div className={styles.controls}>
          <label className={styles.field}>
            Template
            <select
              value={template?.peer_role ?? ''}
              onChange={(e) => chooseTemplate(e.target.value)}
            >
              {!template && <option value="">Choose a template…</option>}
              {templateList.map((t) => (
                <option key={t.peer_role} value={t.peer_role}>
                  {t.label} · {t.peer_role}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            Ranked against
            <select
              value={against ?? ''}
              onChange={(e) => update({ against: e.target.value || null })}
            >
              <option value="">Each in his own position</option>
              {templateList.map((t) => (
                <option key={t.peer_role} value={t.peer_role}>
                  All against {t.label} · {t.peer_role}
                </option>
              ))}
            </select>
          </label>
          <ThresholdControl
            key={minMinutes ?? 'stored'}
            current={minMinutes ?? storedMin ?? MIN_THRESHOLD}
            stored={storedMin}
            onChange={(m) => update({ min: m === null ? null : String(m) })}
          />
        </div>
      )}

      {found.length < MIN_PLAYERS && settled && ids.length > 0 && (
        <p className={styles.intro}>Add one more player to compare.</p>
      )}
      {ids.length > 0 && !template && settled && (
        <p className={styles.intro}>
          The first player has no position, so there’s no default template: choose one above.
        </p>
      )}
      {metrics.isError && <ErrorNote error={metrics.error} />}
      {compare.isError && <ErrorNote error={compare.error} />}
      {ready && compare.isPending && <Loading />}
      {note && (
        <p className={styles.note} role="note">
          {note}
        </p>
      )}
      {compare.data && template && (
        <CompareCharts
          view={compare.data}
          rows={rows}
          chart={parseChart(params.get('chart'))}
          onChart={(chart) => update({ chart: chart === 'radar' ? null : chart })}
        />
      )}
      {compare.data && template && (
        <CompareTable
          view={compare.data}
          rows={rows}
          template={template}
          slots={slots}
          swaps={swaps}
          metrics={byCode}
          scope={key}
          onSwaps={(swap) => update({ swap })}
        />
      )}

      {compare.data && (
        <footer className={styles.provenance}>
          Source:{' '}
          {compare.data.provenance.source === 'pitchapi'
            ? 'PitchAPI'
            : compare.data.provenance.source}{' '}
          · {compare.data.provenance.competition} {compare.data.provenance.season} · groups of
          players with at least {compare.data.min_minutes} minutes
          {compare.data.stored ? '' : ' (custom threshold, computed on the fly)'}
        </footer>
      )}
    </div>
  )
}

/** The team he played most minutes for this season. */
function mainTeam(teams: readonly { name: string; minutes: number }[]): string | undefined {
  return teams.reduce<(typeof teams)[number] | undefined>(
    (best, t) => (best === undefined || t.minutes > best.minutes ? t : best),
    undefined,
  )?.name
}
