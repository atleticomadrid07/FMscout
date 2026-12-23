import { Tabs } from 'radix-ui'
import { useMemo } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'

import { $api } from '../api/client'
import { GroupBadge } from '../components/Badges'
import { ScatterBoard } from '../components/ScatterBoard'
import { ErrorNote, Loading } from '../components/Status'
import { useScope, withScope } from '../state/scope'
import { parseSwaps, templateSlots, validSwaps } from '../viewmodels/templateSwaps'
import styles from './groups/Groups.module.css'
import { RankingsTab } from './groups/RankingsTab'
import { MIN_THRESHOLD, ThresholdControl } from './player/ThresholdControl'

const TABS = [
  { id: 'rankings', label: 'Rankings' },
  { id: 'scatter', label: 'Scatter' },
] as const
type TabId = (typeof TABS)[number]['id']

/** One position's peer group (slice 4d-1): a rankings table on its template's stats and one or
 * more scatters. The URL keeps the season (`s`), the position (path), the tab, a custom
 * threshold (`min`), swapped columns (`swap`, as on the profile), the sort column (`sort`)
 * and the scatters (`plots=npxg:xa,…`). */
export function GroupsPage() {
  const { role: roleParam } = useParams()
  const { key, scope } = useScope()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const minParam = Number(params.get('min'))
  const minMinutes = Number.isInteger(minParam) && minParam >= MIN_THRESHOLD ? minParam : undefined
  const tab: TabId = params.get('tab') === 'scatter' ? 'scatter' : 'rankings'
  const swapParam = params.get('swap')

  const templates = $api.useQuery('get', '/api/v1/templates', {}, { staleTime: Infinity })
  const metrics = $api.useQuery('get', '/api/v1/metrics', {}, { staleTime: Infinity })
  const role = roleParam?.toUpperCase()
  const template = templates.data?.templates.find((t) => t.peer_role === role)
  const byCode = useMemo(
    () => new Map(metrics.data?.metrics.map((m) => [m.code, m])),
    [metrics.data],
  )
  const swaps = useMemo(
    () => (template ? validSwaps(parseSwaps(swapParam), template, byCode) : new Map()),
    [template, swapParam, byCode],
  )
  const slots = template ? templateSlots(template, swaps) : []
  const codes = slots.map((s) => s.shown)
  const sortParam = params.get('sort')
  const sort = sortParam !== null && codes.includes(sortParam) ? sortParam : codes[0]

  // Swaps in the URL are checked against /metrics first: one bad code fails the request.
  const ready = key !== undefined && template !== undefined && (!swapParam || !!metrics.data)
  const rankings = $api.useQuery(
    'get',
    '/api/v1/groups/{role}',
    {
      params: {
        path: { role: role ?? '' },
        query: { scope: key ?? '', metrics: codes.join(','), sort, min_minutes: minMinutes },
      },
    },
    { enabled: ready },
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

  if (key === undefined || templates.isPending) return <Loading />
  if (templates.isError) return <ErrorNote error={templates.error} />
  const positions = templates.data.templates
  const sizes = new Map(scope?.peer_groups.map((g) => [g.role, g.size]))
  const storedMin = scope?.min_minutes ?? null

  return (
    <div className={styles.page}>
      <h1>Groups</h1>
      <div className={styles.controls}>
        <label className={styles.field}>
          Position
          <select
            value={template?.peer_role ?? ''}
            onChange={(e) =>
              // Columns, sort and scatters belong to the old position; tab and threshold stay.
              navigate(
                withScope(`/groups/${e.target.value}`, key, {
                  tab: tab === 'rankings' ? undefined : tab,
                  min: minMinutes,
                }),
              )
            }
          >
            {!template && <option value="">Choose a position…</option>}
            {positions.map((t) => (
              <option key={t.peer_role} value={t.peer_role}>
                {t.label} · {t.peer_role}
              </option>
            ))}
          </select>
        </label>
        {template && (
          <ThresholdControl
            key={minMinutes ?? 'stored'}
            current={minMinutes ?? storedMin ?? MIN_THRESHOLD}
            stored={storedMin}
            onChange={(m) => update({ min: m === null ? null : String(m) })}
          />
        )}
      </div>

      {!template && (
        <section aria-labelledby="positions-heading">
          {role !== undefined && (
            <p className={styles.problem} role="alert">
              There’s no “{roleParam}” position. Pick one of these:
            </p>
          )}
          <h2 id="positions-heading" className={role === undefined ? undefined : 'visually-hidden'}>
            Pick a position
          </h2>
          <ul className={styles.positions}>
            {positions.map((t) => (
              <li key={t.peer_role}>
                <Link to={withScope(`/groups/${t.peer_role}`, key)}>
                  <strong>{t.label}</strong>
                  <span className={styles.muted}>
                    {t.peer_role} ·{' '}
                    {sizes.has(t.peer_role)
                      ? `${sizes.get(t.peer_role)} players`
                      : 'no group this season'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {template && (
        <>
          <p className={styles.groupLine}>
            {rankings.data ? <GroupBadge group={rankings.data.group} /> : '\u00a0'}
          </p>
          <Tabs.Root
            value={tab}
            onValueChange={(value) => update({ tab: value === 'rankings' ? null : value })}
          >
            <Tabs.List className={styles.tabs} aria-label="Group views">
              {TABS.map((t) => (
                <Tabs.Trigger key={t.id} value={t.id} className={styles.tab}>
                  {t.label}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
            <Tabs.Content value="rankings">
              {rankings.isError && <ErrorNote error={rankings.error} />}
              {metrics.isError && <ErrorNote error={metrics.error} />}
              {!rankings.isError && !rankings.data && <Loading />}
              {rankings.data && (
                <RankingsTab
                  view={rankings.data}
                  template={template}
                  slots={slots}
                  swaps={swaps}
                  metrics={byCode}
                  scope={key}
                  onSort={(code) => update({ sort: code === codes[0] ? null : code })}
                  onSwaps={(swap) => update({ swap, sort: null })}
                />
              )}
            </Tabs.Content>
            <Tabs.Content value="scatter">
              {metrics.isError && <ErrorNote error={metrics.error} />}
              {metrics.isPending && <Loading />}
              {metrics.data && (
                <ScatterBoard
                  intro="Top right is better on both stats (an axis marked ↓ is reversed: lower is better). Dashed lines are the group’s medians. Click a dot to open the player; the Rankings tab lists everyone."
                  role={template.peer_role}
                  templateCodes={codes}
                  metrics={byCode}
                  plotsParam={params.get('plots')}
                  scope={key}
                  minMinutes={minMinutes}
                  onPlots={(plots) => update({ plots })}
                />
              )}
            </Tabs.Content>
          </Tabs.Root>
        </>
      )}

      {rankings.data && template && (
        <footer className={styles.provenance}>
          Source:{' '}
          {rankings.data.provenance.source === 'pitchapi'
            ? 'PitchAPI'
            : rankings.data.provenance.source}{' '}
          · {rankings.data.provenance.competition} {rankings.data.provenance.season} · aggregated{' '}
          {rankings.data.provenance.computed_at
            ? new Date(rankings.data.provenance.computed_at).toLocaleDateString(undefined, {
                dateStyle: 'medium',
              })
            : 'never'}
        </footer>
      )}
    </div>
  )
}
