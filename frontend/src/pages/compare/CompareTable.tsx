import { Fragment, useId, useRef, useState } from 'react'
import { Link } from 'react-router'

import type { Schemas } from '../../api/client'
import { DirectionMark, ModelBadge } from '../../components/Badges'
import { MetricPicker } from '../../components/MetricPicker'
import { withScope } from '../../state/scope'
import type { CompareRow, CompareView } from '../../viewmodels/compareView'
import {
  appliesToRole,
  formatSwaps,
  validSwaps,
  withSwap,
  type Metric,
  type Slot,
  type Swaps,
} from '../../viewmodels/templateSwaps'
import styles from './Compare.module.css'

type Props = {
  view: CompareView
  /** compareRows(view, …): shared with the charts. */
  rows: CompareRow[]
  template: Schemas['TemplateOut']
  slots: Slot[]
  swaps: Swaps
  metrics: ReadonlyMap<string, Metric>
  scope: string
  /** The new `swap` parameter (null: none). */
  onSwaps: (swap: string | null) => void
}

type Picking = { original: string; anchor: { current: HTMLElement } }

/** Stats down the side (the template's order and sections), players across. Each cell is the
 * value and his percentile in the group he's ranked against (flipped where lower is better);
 * ▲ marks the best value in the row. Stats can be swapped as on the profile. */
export function CompareTable({
  view,
  rows,
  template,
  slots,
  swaps,
  metrics,
  scope,
  onSwaps,
}: Props) {
  const [editing, setEditing] = useState(false)
  const [picking, setPicking] = useState<Picking | null>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const chipsId = useId()

  const slot = slots.find((s) => s.original === picking?.original)
  const current = slot && metrics.get(slot.shown)
  const original = slot && metrics.get(slot.original)

  return (
    <>
      <div className={styles.toolbar}>
        <p className={styles.caption}>
          Values per 90 minutes or as rates; beside each, his percentile (higher is better, ↓ marks
          a flipped stat). ▲ is the best value in the row.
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
              Edit stats
            </button>
          )}
          {swaps.size > 0 && (
            <button type="button" className={styles.button} onClick={() => onSwaps(null)}>
              Reset stats
            </button>
          )}
        </div>
      </div>
      {editing && metrics.size > 0 && (
        <ul id={chipsId} className={styles.chips} aria-label="Stats">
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

      <div className={styles.scroll} role="region" aria-label="Comparison" tabIndex={0}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col" className={styles.sticky}>
                Stat
              </th>
              {view.players.map((p) => (
                <th key={p.id} scope="col" className={styles.num}>
                  <span className={styles.head}>
                    <Link to={withScope(`/players/${p.id}`, scope)}>{p.name}</Link>
                  </span>
                  <span className={styles.headMeta}>
                    {p.team ?? '—'} · {p.minutes.toLocaleString('en-GB')} min
                  </span>
                  <span className={styles.headMeta}>
                    {p.group
                      ? `vs ${p.group.size} ${p.group.role}s ≥ ${p.group.min_minutes} min`
                      : 'not ranked'}
                  </span>
                  {p.outside_group && p.group && (
                    <span
                      className={styles.outside}
                      title="Ranked against these players without being counted as one of them"
                    >
                      outside the {p.group.role} group
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <Fragment key={row.metric.metric}>
                {row.section !== rows[i - 1]?.section && (
                  <tr className={styles.section}>
                    <th scope="colgroup" colSpan={view.players.length + 1}>
                      {row.section}
                    </th>
                  </tr>
                )}
                <tr>
                  <th
                    scope="row"
                    className={styles.sticky}
                    title={metrics.get(row.metric.metric)?.description}
                  >
                    {row.metric.label}
                    <DirectionMark direction={row.metric.direction} />
                    {row.metric.model && <ModelBadge />}
                  </th>
                  {row.cells.map((cell, j) => (
                    <td key={view.players[j]?.id ?? j} className={styles.num}>
                      <span
                        className={cell.best ? styles.best : undefined}
                        title={cell.reason ?? undefined}
                      >
                        {cell.value}
                        {cell.best && <span className="visually-hidden"> (best)</span>}
                      </span>
                      <span
                        className={styles.pct}
                        title={cell.pct === null ? (cell.reason ?? 'not ranked') : undefined}
                      >
                        {cell.rank}
                      </span>
                    </td>
                  ))}
                </tr>
              </Fragment>
            ))}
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
