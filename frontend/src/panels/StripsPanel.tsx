import { keepPreviousData } from '@tanstack/react-query'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'

import { $api } from '../api/client'
import { DirectionMark } from '../components/Badges'
import { ErrorNote, Loading } from '../components/Status'
import { ordinal } from '../lib/ordinal'
import { withScope } from '../state/scope'
import { formatGroupValue, stripsOf, type StripRow } from '../viewmodels/groupView'
import styles from './Panel.module.css'
import type { PanelContext } from './types'
import { useProfileGroup } from './useProfileGroup'

/** Distribution strips (slice 4d-2): for each stat on his template (with the Overview chart's
 * swaps), every member of the group ranked on it as a dot, and him. Shows whether "88th" is
 * clear of the pack or one of a crowd, which a percentile alone can't. Strips only: bars would
 * repeat the pizza and the Stats tab (D-024). Plain HTML, so rows reflow on a phone. */
export function StripsPanel(context: PanelContext) {
  const navigate = useNavigate()
  const group = useProfileGroup(context)
  const { player, scope, minMinutes } = context
  const view = $api.useQuery(
    'get',
    '/api/v1/groups/{role}',
    {
      params: {
        path: { role: group.role ?? '' },
        query: { scope, metrics: group.codes.join(','), min_minutes: minMinutes },
      },
    },
    {
      enabled: group.ready && group.role !== null && group.codes.length > 0,
      placeholderData: keepPreviousData,
    },
  )
  const rows = useMemo(
    () => (view.data && group.focus ? stripsOf(view.data, group.focus) : []),
    [view.data, group.focus],
  )

  const heading = <h2 className={styles.title}>Distribution</h2>
  if (group.error) return <ErrorNote error={group.error} />
  if (group.role === null) {
    return (
      <>
        {heading}
        <p className={styles.caption}>
          He has no position group: pick a template on the Overview tab to compare him with one.
        </p>
      </>
    )
  }
  if (view.isError) return <ErrorNote error={view.error} />
  if (!view.data || !group.focus) return <Loading />
  const kind = (code: string) => group.metrics.get(code)?.kind
  const outside = rows.some((r) => r.focus?.outside)
  return (
    <>
      <div className={styles.head}>
        {heading}
        <Link to={withScope(`/groups/${view.data.group.role}`, scope, { min: minMinutes })}>
          Ranked list of all {view.data.group.role}s
        </Link>
      </div>
      <div className={styles.ends} aria-hidden="true">
        <span>← worse</span>
        <span>better →</span>
      </div>
      <ul
        className={styles.strips}
        aria-label={`${player.name} among the ${view.data.group.role}s, stat by stat`}
      >
        {rows.map((row) => (
          <Strip
            key={row.metric.metric}
            row={row}
            kind={kind(row.metric.metric)}
            name={player.name}
            onOpen={(id) => navigate(withScope(`/players/${id}`, scope))}
          />
        ))}
      </ul>
      <p className={styles.caption}>
        {group.template?.label} template{group.edited ? ' (edited)' : ''}: each row has every{' '}
        {view.data.group.role} with ≥ {view.data.group.min_minutes} min who is ranked on the stat,
        on that stat’s own scale from worst (left) to best (right). {player.name} is the large dot
        {outside
          ? ', hollow: he isn’t in this group, so he’s compared with it without being counted in it'
          : ''}
        ; his percentile and value are on the right.
      </p>
    </>
  )
}

function Strip({
  row,
  kind,
  name,
  onOpen,
}: {
  row: StripRow
  kind: string | undefined
  name: string
  onOpen: (id: string) => void
}) {
  const value = (v: number | null) => formatGroupValue(v, row.metric, kind)
  const summary = row.focus
    ? `${row.focus.pct ? ordinal(Math.round(row.focus.pct.value)) : 'not ranked'} · ${value(row.focus.value)}`
    : `— ${row.focusReason ?? 'no data'}`
  const range =
    row.worst === null
      ? 'no values'
      : `from ${value(row.worst)} (worst) to ${value(row.best)} (best)`
  return (
    <li className={styles.strip}>
      <div className={styles.stripHead}>
        <span>
          {row.metric.label}
          <DirectionMark direction={row.metric.direction} />
        </span>
        <span className={styles.stripSummary} title={row.focusReason ?? undefined}>
          {summary}
          {row.focusReason && row.focus && (
            <span className="visually-hidden"> ({row.focusReason})</span>
          )}
        </span>
      </div>
      <div
        className={styles.track}
        role="img"
        aria-label={`${row.metric.label}: ${row.dots.length} players ${range}; ${name} ${row.focus ? summary : `has no value (${row.focusReason ?? 'no data'})`}.`}
      >
        {row.dots.map((dot) => (
          // Mouse shortcut only; the keyboard route to a player is the Groups page's table.
          <span
            key={dot.id}
            className={styles.stripDot}
            style={{ left: `${dot.pos * 100}%` }}
            title={`${dot.name} · ${dot.team} · ${value(dot.value)}`}
            onClick={() => onOpen(dot.id)}
          />
        ))}
        {row.focus && (
          <span
            className={`${styles.stripFocus} ${row.focus.outside ? styles.stripOutside : ''}`}
            style={{ left: `${row.focus.pos * 100}%` }}
            title={`${name} · ${summary}`}
          />
        )}
      </div>
    </li>
  )
}
