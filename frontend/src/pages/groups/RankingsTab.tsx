import { useId, useRef, useState } from 'react'
import { Link } from 'react-router'

import type { Schemas } from '../../api/client'
import { DirectionMark, ModelBadge } from '../../components/Badges'
import { MetricPicker } from '../../components/MetricPicker'
import { ordinal } from '../../lib/ordinal'
import { withScope } from '../../state/scope'
import { formatGroupValue } from '../../viewmodels/groupView'
import { displayPercentile } from '../../viewmodels/statLine'
import {
  appliesToRole,
  formatSwaps,
  validSwaps,
  withSwap,
  type Metric,
  type Slot,
  type Swaps,
} from '../../viewmodels/templateSwaps'
import styles from './Groups.module.css'

type Props = {
  view: Schemas['GroupViewOut']
  template: Schemas['TemplateOut']
  slots: Slot[]
  swaps: Swaps
  metrics: ReadonlyMap<string, Metric>
  scope: string
  onSort: (code: string) => void
  /** The new `swap` parameter (null: none). */
  onSwaps: (swap: string | null) => void
}

type Picking = { original: string; anchor: { current: HTMLElement } }

/** Every member on the template's stats (swappable, as on the profile), best first on the
 * chosen column. The API sorts, so the order is the same as `report peers`. Each cell is the
 * value and, beside it, the percentile (flipped where lower is better). */
export function RankingsTab({
  view,
  template,
  slots,
  swaps,
  metrics,
  scope,
  onSort,
  onSwaps,
}: Props) {
  const [editing, setEditing] = useState(false)
  const [picking, setPicking] = useState<Picking | null>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const chipsId = useId()
  const edited = swaps.size > 0
  const sortMetric = view.metrics.find((m) => m.metric === view.sort)

  const slot = slots.find((s) => s.original === picking?.original)
  const current = slot && metrics.get(slot.shown)
  const original = slot && metrics.get(slot.original)

  return (
    <>
      <div className={styles.toolbar}>
        <p className={styles.caption}>
          Best first on <strong>{sortMetric?.label}</strong>
          {sortMetric?.direction === 'lower' ? ' (lowest first: lower is better)' : ''}. Click a
          column to sort by it. Percentiles beside each value: higher is better (↓ marks a flipped
          stat).
        </p>
        <div className={styles.buttons}>
          {metrics.size > 0 && (
            <button
              ref={editButton}
              type="button"
              className={styles.button}
              aria-expanded={editing}
              aria-controls={chipsId}
              onClick={() => setEditing((on) => !on)}
            >
              Edit columns
            </button>
          )}
          {edited && (
            <button type="button" className={styles.button} onClick={() => onSwaps(null)}>
              Reset columns
            </button>
          )}
        </div>
      </div>
      {editing && metrics.size > 0 && (
        <ul id={chipsId} className={styles.chips} aria-label="Columns">
          {slots.map((s) => {
            const swapped = s.shown !== s.original
            return (
              <li key={s.original}>
                <button
                  type="button"
                  className={`${styles.chip} ${swapped ? styles.chipSwapped : ''}`}
                  aria-haspopup="dialog"
                  title={
                    swapped
                      ? `${s.section} · replaces ${metrics.get(s.original)?.label}`
                      : s.section
                  }
                  onClick={(e) =>
                    setPicking({ original: s.original, anchor: { current: e.currentTarget } })
                  }
                >
                  {metrics.get(s.shown)?.label}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className={styles.scroll} role="region" aria-label="Rankings" tabIndex={0}>
        <table className={styles.rankings}>
          <thead>
            <tr>
              <th scope="col" className={styles.num}>
                #
              </th>
              <th scope="col" className={styles.sticky}>
                Player
              </th>
              <th scope="col">Team</th>
              <th scope="col" className={styles.num}>
                Minutes
              </th>
              {view.metrics.map((m) => {
                const sorted = m.metric === view.sort
                return (
                  <th
                    key={m.metric}
                    scope="col"
                    className={styles.num}
                    aria-sort={
                      sorted ? (m.direction === 'lower' ? 'ascending' : 'descending') : undefined
                    }
                  >
                    <button
                      type="button"
                      className={`${styles.sortButton} ${sorted ? styles.sorted : ''}`}
                      title={`${metrics.get(m.metric)?.description ?? m.label} · ${m.ranked_among} of ${view.group.size} ranked`}
                      onClick={() => onSort(m.metric)}
                    >
                      {m.label}
                      <DirectionMark direction={m.direction} />
                      {m.model && <ModelBadge />}
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {view.players.map((player, index) => {
              const hasSortValue = player.values[view.sort]?.value != null
              return (
                <tr key={player.id}>
                  <td className={`${styles.num} ${styles.muted}`}>
                    {hasSortValue ? index + 1 : '—'}
                  </td>
                  <th scope="row" className={styles.sticky}>
                    <Link to={withScope(`/players/${player.id}`, scope)}>{player.name}</Link>
                  </th>
                  <td className={styles.team}>{player.team}</td>
                  <td className={styles.num}>{player.minutes.toLocaleString('en-GB')}</td>
                  {view.metrics.map((m) => {
                    const cell = player.values[m.metric]
                    const pct = cell && displayPercentile({ pct: cell.pct, direction: m.direction })
                    return (
                      <td
                        key={m.metric}
                        className={`${styles.num} ${m.metric === view.sort ? styles.sortedCell : ''}`}
                      >
                        <span title={cell?.reason ?? undefined}>
                          {formatGroupValue(cell?.value ?? null, m, metrics.get(m.metric)?.kind)}
                        </span>
                        <span
                          className={styles.pct}
                          title={pct ? undefined : (cell?.reason ?? 'not ranked')}
                        >
                          {pct ? ordinal(Math.round(pct.value)) : '—'}
                        </span>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {picking && current && original && (
        <MetricPicker
          key={picking.original}
          metrics={[...metrics.values()].filter((m) => appliesToRole(m, template.peer_role))}
          shown={new Set(slots.map((s) => s.shown))}
          takenLabel="in the table"
          current={current}
          original={original}
          anchor={picking.anchor}
          onPick={(code) => {
            onSwaps(
              formatSwaps(validSwaps(withSwap(swaps, picking.original, code), template, metrics)),
            )
            setPicking(null)
          }}
          onClose={() => setPicking(null)}
          returnFocus={() => {
            if (picking.anchor.current.isConnected) picking.anchor.current.focus()
            else editButton.current?.focus()
          }}
        />
      )}
    </>
  )
}
