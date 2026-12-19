import { $api } from '../api/client'
import { ErrorNote, Loading } from '../components/Status'
import { ordinal } from '../lib/ordinal'
import { displayPercentile, formatValue, type StatLine } from '../viewmodels/statLine'
import styles from './Panel.module.css'
import type { PanelContext } from './types'

const OUTFIELD = ['goals', 'xg', 'assists', 'xa'] as const
const KEEPER = ['saves', 'goals_conceded', 'goals_prevented', 'xgot_faced'] as const

/** Output (outcomes) next to the template chart, which only has process stats (D-015). */
export function OutputPanel({ player, scope, minMinutes, against }: PanelContext) {
  const keeper = player.peer_role === 'GK' || player.primary_role === 'GK'
  const codes = keeper ? KEEPER : OUTFIELD
  const stats = $api.useQuery('get', '/api/v1/players/{player_id}/stats', {
    params: {
      path: { player_id: player.id },
      query: { scope, metrics: codes.join(','), min_minutes: minMinutes, against },
    },
  })
  if (stats.isPending) return <Loading />
  if (stats.isError) return <ErrorNote error={stats.error} />
  const byCode = new Map(stats.data.stats.map((s) => [s.metric, s]))
  const goals = byCode.get('goals')
  const xg = byCode.get('xg')
  const finishing = goals?.total != null && xg?.total != null ? goals.total - xg.total : null

  return (
    <>
      <div className={styles.head}>
        <h2 className={styles.title}>Output</h2>
      </div>
      <dl className={styles.tiles}>
        {codes.map((code) => {
          const line = byCode.get(code)
          return line ? <Tile key={code} line={line} /> : null
        })}
        {!keeper && finishing !== null && (
          <div className={styles.tile}>
            <dt title="Goals minus xG. Both include penalties, so penalty takers aren't favoured.">
              Goals − xG
            </dt>
            <dd>
              <span className={styles.big}>
                {finishing > 0 ? '+' : ''}
                {finishing.toFixed(1)}
              </span>
              <span className={styles.small}>
                {Math.abs(finishing) < 0.05
                  ? 'level with what the model expected'
                  : `${finishing > 0 ? 'more' : 'fewer'} goals than the model expected`}
              </span>
            </dd>
          </div>
        )}
      </dl>
      <p className={styles.caption}>
        Season totals; per 90 and percentile
        {stats.data.group ? ` vs ${stats.data.group.role}s` : ''} underneath.
      </p>
    </>
  )
}

function Tile({ line }: { line: StatLine }) {
  const pct = displayPercentile(line)
  return (
    <div className={styles.tile}>
      <dt>
        {line.label}
        {line.model ? ' (model)' : ''}
      </dt>
      <dd>
        <span className={styles.big}>{formatValue(line, 'totals')}</span>
        <span className={styles.small}>
          {formatValue(line, 'per90')} per 90
          {pct ? ` · ${ordinal(Math.round(pct.value))}` : ''}
        </span>
      </dd>
    </div>
  )
}
