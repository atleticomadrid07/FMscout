import { keepPreviousData } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useNavigate } from 'react-router'

import { $api } from '../api/client'
import { EChart } from '../charts/EChart'
import { axisName, scatterOption } from '../charts/scatterOptions'
import { readChartTokens } from '../charts/tokens'
import { withScope } from '../state/scope'
import { useThemeMode } from '../theme/ThemeContext'
import {
  axisUnit,
  formatPlots,
  MAX_PLOTS,
  nextPlot,
  parsePlots,
  scatterOf,
  validPlots,
  type FocusPlayer,
  type Plot,
} from '../viewmodels/groupView'
import { groupByCategory } from '../viewmodels/statLine'
import { appliesToRole, type Metric } from '../viewmodels/templateSwaps'
import styles from './ScatterBoard.module.css'
import { ErrorNote, Loading } from './Status'

type Props = {
  role: string
  templateCodes: readonly string[]
  metrics: ReadonlyMap<string, Metric>
  plotsParam: string | null
  scope: string
  minMinutes: number | undefined
  /** The new `plots` parameter (null: the default scatter). */
  onPlots: (plots: string | null) => void
  /** On a profile: the player to mark on every scatter. */
  focus?: FocusPlayer
  /** How to read the charts, above them. */
  intro: string
}

/** One or more scatters of a group (up to MAX_PLOTS), each with its own two stats, kept in
 * the URL (`plots`). The Groups page's Scatter tab and the profile's (slices 4d-1, 4d-2). */
export function ScatterBoard({
  role,
  templateCodes,
  metrics,
  plotsParam,
  scope,
  minMinutes,
  onPlots,
  focus,
  intro,
}: Props) {
  const plots = validPlots(parsePlots(plotsParam), role, metrics)
  const choices = useMemo(() => {
    const own = [...metrics.values()].filter((m) => appliesToRole(m, role))
    return groupByCategory(
      own.map((m) => ({ metric: m.code, label: m.label })),
      own,
    )
  }, [metrics, role])
  const set = (next: Plot[]) => onPlots(formatPlots(next, role))

  return (
    <>
      <div className={styles.toolbar}>
        <p className={styles.caption}>{intro}</p>
        <div className={styles.buttons}>
          <button
            type="button"
            className={styles.button}
            disabled={plots.length >= MAX_PLOTS}
            title={plots.length >= MAX_PLOTS ? `At most ${MAX_PLOTS} scatters` : undefined}
            onClick={() => set([...plots, nextPlot(plots, templateCodes, role)])}
          >
            Add scatter
          </button>
        </div>
      </div>
      <div className={styles.scatters}>
        {plots.map((plot, index) => (
          <ScatterCard
            // By place, not by stats: changing an axis keeps the card (and the keyboard focus).
            key={index}
            plot={plot}
            role={role}
            choices={choices}
            metrics={metrics}
            scope={scope}
            minMinutes={minMinutes}
            focus={focus}
            onChange={(changed) => set(plots.map((p, i) => (i === index ? changed : p)))}
            onRemove={plots.length > 1 ? () => set(plots.filter((_, i) => i !== index)) : undefined}
          />
        ))}
      </div>
    </>
  )
}

function ScatterCard({
  plot,
  role,
  choices,
  metrics,
  scope,
  minMinutes,
  focus,
  onChange,
  onRemove,
}: {
  plot: Plot
  role: string
  choices: { category: string; lines: { metric: string; label: string }[] }[]
  metrics: ReadonlyMap<string, Metric>
  scope: string
  minMinutes: number | undefined
  focus: FocusPlayer | undefined
  onChange: (plot: Plot) => void
  onRemove: (() => void) | undefined
}) {
  const navigate = useNavigate()
  const theme = useThemeMode()
  const view = $api.useQuery(
    'get',
    '/api/v1/groups/{role}',
    {
      params: {
        path: { role },
        query: { scope, metrics: `${plot.x},${plot.y}`, sort: plot.x, min_minutes: minMinutes },
      },
    },
    { placeholderData: keepPreviousData },
  )
  const { x, y } = plot
  // Keyed on the codes: `plot` is a new object on every render of the tab.
  const scatter = useMemo(
    () => view.data && scatterOf(view.data, { x, y }, focus),
    [view.data, x, y, focus],
  )
  const option = useMemo(() => {
    void theme // re-read the CSS tokens when the theme changes
    if (!scatter) return undefined
    const kinds = { x: metrics.get(scatter.x.metric)?.kind, y: metrics.get(scatter.y.metric)?.kind }
    const units = { x: axisUnit(scatter.x, kinds.x), y: axisUnit(scatter.y, kinds.y) }
    return scatterOption(scatter, readChartTokens(), units, kinds)
  }, [scatter, metrics, theme])

  const axisSelect = (axis: 'x' | 'y', label: string) => {
    const other = axis === 'x' ? plot.y : plot.x
    return (
      <label className={styles.field}>
        {label}
        <select value={plot[axis]} onChange={(e) => onChange({ ...plot, [axis]: e.target.value })}>
          {choices.map(({ category, lines }) => (
            <optgroup key={category} label={category}>
              {lines.map((m) => (
                <option key={m.metric} value={m.metric} disabled={m.metric === other}>
                  {m.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
    )
  }

  const labelled = scatter?.points.filter((p) => p.labelled).map((p) => p.name) ?? []
  // Members drawn: an outsider is compared with the group, not counted in it.
  const drawn = scatter?.points.filter((p) => !p.outside).length ?? 0
  return (
    <section
      className={styles.card}
      aria-label={scatter ? `${scatter.x.label} against ${scatter.y.label}` : 'Scatter'}
    >
      <div className={styles.cardHead}>
        {axisSelect('x', 'Across (x)')}
        {axisSelect('y', 'Up (y)')}
        {onRemove && (
          <button type="button" className={styles.button} onClick={onRemove}>
            Remove
          </button>
        )}
      </div>
      {view.isError && <ErrorNote error={view.error} />}
      {view.isPending && <Loading />}
      {scatter && option && view.data && (
        <>
          <EChart
            option={option}
            height={420}
            label={`Scatter of ${drawn} ${view.data.group.role}s: ${axisName(scatter.x)} across, ${axisName(scatter.y)} up. Named: ${labelled.join(', ')}.`}
            onClick={(click) => {
              const point =
                click.dataIndex === undefined ? undefined : scatter.points[click.dataIndex]
              if (click.seriesType === 'scatter' && point && !point.focus) {
                navigate(withScope(`/players/${point.id}`, scope))
              }
            }}
          />
          <p className={styles.caption}>
            {drawn} of {view.data.group.size} {view.data.group.role}s with ≥{' '}
            {view.data.group.min_minutes} min
            {view.data.group.stored ? '' : ' (custom threshold)'}
            {view.data.group.small_sample ? ' · ⚠ small sample' : ''}.
            {scatter.leftOut > 0 &&
              ` ${scatter.leftOut} left out: no percentile on one of the stats (no data, or too few attempts).`}
            {focus && !scatter.focusMissing && (
              <>
                {' '}
                {focus.name} is the large dot
                {scatter.points.at(-1)?.outside
                  ? ', hollow: he isn’t in this group, so he’s compared with it without being counted in it'
                  : ''}
                .
              </>
            )}
            {scatter.focusMissing && ` ${scatter.focusMissing}.`}
          </p>
        </>
      )}
    </section>
  )
}
