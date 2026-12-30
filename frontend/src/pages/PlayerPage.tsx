import { Tabs } from 'radix-ui'
import { Link, useParams, useSearchParams } from 'react-router'

import { $api } from '../api/client'
import { GroupBadge } from '../components/Badges'
import { ErrorNote, Loading } from '../components/Status'
import { PANELS, TABS } from '../panels/registry'
import type { PanelContext } from '../panels/types'
import { useScope, withScope } from '../state/scope'
import { rankedRole, templatesFor } from '../viewmodels/rankGroup'
import { AgainstSelect } from './player/AgainstSelect'
import { CoverageNotes } from './player/CoverageNotes'
import styles from './player/Player.module.css'
import { PlayerFacts, PlayerHeader } from './player/PlayerHeader'
import { plural } from '../lib/plural'
import { SixOrEight } from './player/SixOrEight'
import { MIN_THRESHOLD, ThresholdControl } from './player/ThresholdControl'

/** Player profile: his main info at the top, then tabs of panels. The URL keeps the season
 * (`s`), the tab (`tab`), a custom group threshold (`min`), the position he's ranked
 * against (`against`, by default the template's: viewmodels/rankGroup) and each panel's own settings. */
export function PlayerPage() {
  const { id = '' } = useParams()
  const { key, scope } = useScope()
  const [params, setParams] = useSearchParams()
  const minParam = Number(params.get('min'))
  const minMinutes = Number.isInteger(minParam) && minParam >= MIN_THRESHOLD ? minParam : undefined
  const tab = TABS.find((t) => t.id === params.get('tab'))?.id ?? TABS[0]?.id ?? 'overview'
  const ready = key !== undefined && id !== ''

  const player = $api.useQuery(
    'get',
    '/api/v1/players/{player_id}',
    { params: { path: { player_id: id }, query: { scope: key ?? '' } } },
    { enabled: ready },
  )
  const templates = $api.useQuery('get', '/api/v1/templates', {}, { staleTime: Infinity })
  const tpl = params.get('tpl')
  const againstParam = params.get('against')
  // Until the templates are in, a position in the URL can't be checked.
  const undecided = (tpl !== null || againstParam !== null) && templates.isPending
  const templateList = templates.data?.templates ?? []
  const role = player.data ? rankedRole(player.data, templateList, tpl, againstParam) : null
  const against = role === null || role === player.data?.peer_role ? undefined : role

  // The group at the chosen threshold and position (cheap and cached).
  const groupAtThreshold = $api.useQuery(
    'get',
    '/api/v1/players/{player_id}/stats',
    {
      params: {
        path: { player_id: id },
        query: { scope: key ?? '', metrics: 'goals,saves', min_minutes: minMinutes, against },
      },
    },
    { enabled: ready && !undecided && role !== null },
  )

  function setParam(name: string, value: string | null) {
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (value === null) next.delete(name)
      else next.set(name, value)
      return next
    })
  }

  if (!ready || player.isPending || undecided) return <Loading />
  if (player.isError) return <ErrorNote error={player.error} />
  const p = player.data
  const storedMin = scope?.min_minutes ?? null
  const group =
    minMinutes === undefined && against === undefined
      ? p.group
      : (groupAtThreshold.data?.group ?? null)
  const context: PanelContext = { player: p, scope: key, minMinutes, against }

  return (
    <div className={styles.page}>
      <section className={styles.profile} aria-label="Player">
        <PlayerHeader player={p}>
          <Link className={styles.compareLink} to={withScope('/compare', key, { players: p.id })}>
            Compare
          </Link>
        </PlayerHeader>
        <PlayerFacts player={p} />
        <div className={styles.groupRow}>
          <p className={styles.groupLine}>
            Percentiles vs{' '}
            {group ? <GroupBadge group={group} /> : <span className={styles.muted}>—</span>}
            {against !== undefined && (
              <span
                className={styles.flag}
                title="He's ranked against these players without being counted as one of them"
              >
                outside his position
              </span>
            )}
          </p>
          <AgainstSelect
            options={templatesFor(p, templateList)}
            value={role}
            own={p.peer_role}
            onChange={(next) => {
              // Only written when it differs from what the template already implies.
              const implied = rankedRole(p, templateList, tpl, null)
              setParam('against', next === implied ? null : next)
            }}
          />
          {role !== null && (
            <ThresholdControl
              key={minMinutes ?? 'stored'}
              current={minMinutes ?? storedMin ?? MIN_THRESHOLD}
              stored={storedMin}
              onChange={(m) => setParam('min', m === null ? null : String(m))}
            />
          )}
        </div>
      </section>
      <CoverageNotes player={p} ranked={against !== undefined} />
      {p.six_or_eight && <SixOrEight block={p.six_or_eight} />}

      <Tabs.Root
        value={tab}
        onValueChange={(value) => setParam('tab', value === TABS[0]?.id ? null : value)}
      >
        <Tabs.List className={styles.tabs} aria-label="Profile sections">
          {TABS.map((t) => (
            <Tabs.Trigger key={t.id} value={t.id} className={styles.tab}>
              {t.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {TABS.map((t) => (
          <Tabs.Content key={t.id} value={t.id} className={styles.panels}>
            {t.panels.map((panelId) => {
              const panel = PANELS[panelId]
              return (
                <section
                  key={panelId}
                  className={`${styles.panel} ${styles[panel.size]}`}
                  aria-label={panel.title}
                >
                  <panel.Component {...context} />
                </section>
              )
            })}
          </Tabs.Content>
        ))}
      </Tabs.Root>

      <footer className={styles.provenance}>
        Source: {p.provenance.source === 'pitchapi' ? 'PitchAPI' : p.provenance.source} ·{' '}
        {p.provenance.competition} {p.provenance.season} · {p.minutes.toLocaleString('en-GB')} min
        in {plural(p.matches, 'match', 'matches')} · aggregated{' '}
        {p.provenance.computed_at
          ? new Date(p.provenance.computed_at).toLocaleDateString(undefined, {
              dateStyle: 'medium',
            })
          : 'never'}
      </footer>
    </div>
  )
}
