import { ToggleGroup } from 'radix-ui'
import { useMemo, type CSSProperties } from 'react'

import { EChart } from '../../charts/EChart'
import { compareRadarOption, type RadarPlayer } from '../../charts/compareOptions'
import { readChartTokens } from '../../charts/tokens'
import { useThemeMode } from '../../theme/ThemeContext'
import {
  barRows,
  LAYERED_MAX,
  radarRows,
  seriesNames,
  type BarCell,
  type CompareChart,
} from '../../viewmodels/compareChart'
import type { CompareRow, CompareView } from '../../viewmodels/compareView'
import styles from './Compare.module.css'

const HEIGHT = { layered: 480, multiple: 300 }
const MIN_AXES = 3 // fewer isn't a polygon

type Props = {
  view: CompareView
  rows: CompareRow[]
  chart: CompareChart
  onChart: (chart: CompareChart) => void
}

/** The percentiles as a picture, above the table that has the exact numbers. Radar: one
 * layered polygon (≤ 3 players) or one radar per player; Bars: a bar per player per stat. */
export function CompareCharts({ view, rows, chart, onChart }: Props) {
  const theme = useThemeMode()
  const { drawn, missing } = useMemo(() => radarRows(rows), [rows])
  const layered = view.players.length <= LAYERED_MAX
  const names = useMemo(() => seriesNames(view.players), [view.players])
  const radarPlayers = useMemo<RadarPlayer[]>(
    () =>
      view.players.map((player, column) => ({
        player,
        name: names[column] ?? player.name,
        column,
        colour: column,
      })),
    [view.players, names],
  )

  const options = useMemo(() => {
    void theme // re-read the CSS tokens when the theme changes
    const tokens = readChartTokens()
    if (layered) return [compareRadarOption(drawn, radarPlayers, tokens)]
    // One radar each, all in the first colour: the card's title names him.
    return radarPlayers.map((p) => compareRadarOption(drawn, [{ ...p, colour: 0 }], tokens, true))
  }, [drawn, radarPlayers, layered, theme])

  return (
    <section className={styles.charts} aria-label="Comparison chart">
      <div className={styles.chartBar}>
        <ToggleGroup.Root
          type="single"
          className={styles.toggle}
          value={chart}
          onValueChange={(value) => value && onChart(value as CompareChart)}
          aria-label="Chart"
        >
          <ToggleGroup.Item value="radar">Radar</ToggleGroup.Item>
          <ToggleGroup.Item value="bars">Bars</ToggleGroup.Item>
        </ToggleGroup.Root>
        <p className={styles.caption}>
          Percentiles, outward or longer = better (↓ marks a flipped stat). A dashed outline or
          hollow bar is a player ranked outside his own position.
        </p>
      </div>

      {chart === 'radar' &&
        (drawn.length < MIN_AXES ? (
          <p className={styles.caption}>
            A radar needs at least {MIN_AXES} stats that every player has a percentile on, and these
            players share {drawn.length === 0 ? 'none' : `only ${drawn.length}`} (a goalkeeper and
            outfield players share few). Use Bars, or remove a player.
          </p>
        ) : layered ? (
          <EChart
            option={options[0]!}
            height={HEIGHT.layered}
            label={`Radar of ${view.players.map((p) => p.name).join(', ')} on ${drawn.length} stats`}
          />
        ) : (
          <ul className={styles.multiples}>
            {view.players.map((p, i) => (
              <li key={p.id} className={styles.multiple}>
                <h3>{names[i]}</h3>
                <EChart
                  option={options[i]!}
                  height={HEIGHT.multiple}
                  label={`Radar of ${p.name} on ${drawn.length} stats`}
                />
              </li>
            ))}
          </ul>
        ))}
      {chart === 'radar' && missing.length > 0 && drawn.length >= MIN_AXES && (
        <p className={styles.caption}>
          Not on the radar (a player has no percentile):{' '}
          {missing.map((r) => r.metric.label).join(', ')}. The bars and the table show them.
        </p>
      )}

      {chart === 'bars' && <Bars rows={rows} view={view} />}
    </section>
  )
}

function Bars({ rows, view }: { rows: CompareRow[]; view: CompareView }) {
  const bars = barRows(rows, view.players)
  return (
    <>
      {view.players.length <= LAYERED_MAX && (
        <ul className={styles.legend} aria-hidden="true">
          {seriesNames(view.players).map((name, i) => (
            <li key={view.players[i]?.id ?? i}>
              <span className={styles.swatch} style={colourVar(i)} />
              {name}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.barGroups}>
        {bars.map((row) => (
          <div key={row.metric} className={styles.barGroup}>
            <h3 className={styles.barStat}>
              {row.label}
              {row.flipped && <span aria-label=" (lower is better)"> ↓</span>}
            </h3>
            <ul className={styles.barList}>
              {row.bars.map((bar, i) => (
                <Bar key={view.players[i]?.id ?? i} bar={bar} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  )
}

function Bar({ bar }: { bar: BarCell }) {
  return (
    <li className={styles.barItem}>
      <span className={styles.barName}>{bar.name}</span>
      <span
        className={`${styles.barTrack} ${bar.outside ? styles.barOutside : ''}`}
        role="img"
        aria-label={
          bar.pct === null
            ? `${bar.name}: no percentile (${bar.reason})`
            : `${bar.name}: ${bar.rank} percentile, ${bar.value}${bar.outside ? ', ranked outside his position' : ''}`
        }
      >
        {bar.pct !== null && (
          <span
            className={styles.barFill}
            style={{ width: `${Math.max(bar.pct, 1.5)}%`, ...colourVar(bar.colour) }}
          />
        )}
      </span>
      <span className={styles.barRank} title={bar.reason ?? bar.value}>
        {bar.pct === null ? `— ${bar.reason}` : bar.rank}
      </span>
    </li>
  )
}

/** The bar's colour: a player's series colour, or the single bar colour with many players. */
function colourVar(slot: number | null): CSSProperties {
  return {
    '--bar-colour': slot === null ? 'var(--bar)' : `var(--series-${slot + 1})`,
  } as CSSProperties
}
