import { useMemo, useState } from 'react'

import type { Schemas } from '../../api/client'
import { DirectionMark, ModelBadge } from '../../components/Badges'
import { PercentileBar } from '../../components/PercentileBar'
import { ordinal } from '../../lib/ordinal'
import {
  displayPercentile,
  formatValue,
  groupByCategory,
  type StatLine,
  type StatView,
} from '../../viewmodels/statLine'
import styles from './Player.module.css'

type Props = {
  lines: readonly StatLine[]
  metrics: readonly Schemas['MetricOut'][]
  view: StatView
  onView: (view: StatView) => void
  playerMinutes: number
  /** When he isn't ranked at all, the one reason (shown once above), not on every row. */
  unrankedReason: string | null
  /** The group the percentiles are against (named once, in the column header). */
  group: Schemas['GroupOut'] | null
}

/** Every stat he has, grouped by category: value (per 90 or totals), percentile in his
 * group, and the minutes behind it. No data shows "—" with the reason, never 0. */
export function StatTable({
  lines,
  metrics,
  view,
  onView,
  playerMinutes,
  unrankedReason,
  group,
}: Props) {
  const [filter, setFilter] = useState('')
  const descriptions = useMemo(
    () => new Map(metrics.map((m) => [m.code, m.description])),
    [metrics],
  )
  const groups = useMemo(() => {
    const needle = filter.trim().toLowerCase()
    const shown = needle ? lines.filter((l) => l.label.toLowerCase().includes(needle)) : lines
    return groupByCategory(shown, metrics)
  }, [lines, metrics, filter])

  return (
    <section aria-labelledby="stats-heading">
      <div className={styles.toolbar}>
        <h2 id="stats-heading">All stats</h2>
        <div className={styles.segmented} role="group" aria-label="Show values as">
          <button type="button" aria-pressed={view === 'per90'} onClick={() => onView('per90')}>
            Per 90
          </button>
          <button type="button" aria-pressed={view === 'totals'} onClick={() => onView('totals')}>
            Totals
          </button>
        </div>
        <label className={styles.filter}>
          <span className="visually-hidden">Filter stats</span>
          <input
            type="search"
            placeholder="Filter stats…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
      </div>
      <p className={styles.muted}>
        {view === 'per90'
          ? 'Counts per 90 minutes; success rates as a percentage.'
          : 'Season totals; success rates as successes / attempts.'}{' '}
        {unrankedReason
          ? `No percentiles (${unrankedReason}).`
          : 'Percentiles always compare per 90 or rate.'}
      </p>
      <table className={styles.stats}>
        <thead>
          <tr>
            <th scope="col">Stat</th>
            <th scope="col" className={styles.num}>
              {view === 'per90' ? 'Per 90 / rate' : 'Total'}
            </th>
            <th
              scope="col"
              title="Where he ranks in his position group, 0–100: 95th = better than about 95% of them"
            >
              {group ? `Percentile vs ${group.size} ${group.role}s` : 'Percentile'}
            </th>
            <th scope="col" className={styles.num} title="Minutes with data for this stat">
              Minutes
            </th>
          </tr>
        </thead>
        {groups.map((section) => (
          <tbody key={section.category}>
            <tr className={styles.category}>
              <th scope="colgroup" colSpan={4}>
                {section.category}
              </th>
            </tr>
            {section.lines.map((line) => (
              <Row
                key={line.metric}
                line={line}
                view={view}
                description={descriptions.get(line.metric)}
                playerMinutes={playerMinutes}
                hideReason={unrankedReason !== null && line.reason === unrankedReason}
                groupSize={group?.size ?? null}
              />
            ))}
          </tbody>
        ))}
      </table>
      {groups.length === 0 && <p className={styles.muted}>No stat matches “{filter}”.</p>}
    </section>
  )
}

function Row({
  line,
  view,
  description,
  playerMinutes,
  hideReason,
  groupSize,
}: {
  line: StatLine
  view: StatView
  description: string | undefined
  playerMinutes: number
  hideReason: boolean
  groupSize: number | null
}) {
  const pct = displayPercentile(line)
  return (
    <tr>
      <th scope="row" className={styles.statName} title={description}>
        {line.label}
        {line.model && <ModelBadge />}
        <DirectionMark direction={line.direction} />
      </th>
      <td className={styles.num}>{formatValue(line, view)}</td>
      <td>
        {pct ? (
          <span className={styles.pct}>
            <PercentileBar pct={pct} />
            <span className={styles.pctValue}>{ordinal(Math.round(pct.value))}</span>
            {line.ranked_among !== null && line.ranked_among !== groupSize && (
              <span
                className={styles.of}
                title={`Only ${line.ranked_among} players in the group have enough minutes or attempts to be ranked on this stat`}
              >
                ({line.ranked_among} ranked)
              </span>
            )}
          </span>
        ) : (
          <span className={styles.reason}>{hideReason ? '—' : (line.reason ?? 'not ranked')}</span>
        )}
      </td>
      <td className={`${styles.num} ${line.minutes < playerMinutes ? styles.fewer : ''}`}>
        {line.minutes.toLocaleString('en-GB')}
      </td>
    </tr>
  )
}
