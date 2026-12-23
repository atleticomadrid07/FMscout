/** ECharts options for a group scatter (pure: tokens and a Scatter in, option out). Top right
 * is always better: an axis whose stat is lower-is-better is reversed. Dashed lines are the
 * medians; the best players are named, the rest on hover. */
import { ordinal } from '../lib/ordinal'
import { formatGroupValue, type Scatter, type ScatterPoint } from '../viewmodels/groupView'
import { escapeHtml } from './profileOptions'
import type { EChartsOption } from './echarts'
import type { ChartTokens } from './tokens'

type Kinds = { x: string | undefined; y: string | undefined }

/** "Non-penalty xG ↓" for a reversed axis. */
export function axisName(metric: Scatter['x']): string {
  return metric.direction === 'lower' ? `${metric.label} ↓` : metric.label
}

function tooltipHtml(point: ScatterPoint, scatter: Scatter, kinds: Kinds): string {
  const line = (axis: 'x' | 'y') => {
    const metric = scatter[axis]
    const raw = axis === 'x' ? point.rawX : point.rawY
    const pct = axis === 'x' ? point.xPct : point.yPct
    const value = formatGroupValue(raw, metric, kinds[axis])
    return `${escapeHtml(metric.label)}: ${value} (${pct === null ? 'not ranked' : ordinal(Math.round(pct))})`
  }
  return (
    `<strong>${escapeHtml(point.name)}</strong>` +
    (point.outside ? ' (not in this group)' : '') +
    '<br/>' +
    `${escapeHtml(point.team)} · ${point.minutes.toLocaleString('en-GB')} min<br/>` +
    `${line('x')}<br/>${line('y')}`
  )
}

/** The viewed player: larger, in the second series colour; hollow when he's outside the
 * group (compared with it, not one of it). */
export function focusStyle(point: { outside: boolean }, tokens: ChartTokens) {
  const colour = tokens.series[1] ?? tokens.text
  return {
    symbolSize: 14,
    itemStyle: point.outside
      ? { color: tokens.surface, borderColor: colour, borderWidth: 3, opacity: 1 }
      : { color: colour, borderColor: tokens.surface, borderWidth: 1.5, opacity: 1 },
  }
}

export function scatterOption(
  scatter: Scatter,
  tokens: ChartTokens,
  units: { x: string; y: string },
  kinds: Kinds,
): EChartsOption {
  const axis = (metric: Scatter['x'], unit: string, gap: number) => ({
    type: 'value',
    scale: true, // start near the data, not at 0
    inverse: metric.direction === 'lower',
    name: axisName(metric),
    nameLocation: 'middle',
    nameGap: gap,
    nameTextStyle: { color: tokens.text, fontSize: 12 },
    axisLine: { lineStyle: { color: tokens.baseline } },
    axisTick: { show: false },
    axisLabel: {
      color: tokens.muted,
      fontSize: 11,
      formatter: (v: number) => `${Number(v.toFixed(2))}${unit}`,
    },
    splitLine: { lineStyle: { color: tokens.grid } },
  })
  // Names go on the side facing the middle, so the best players (top right, by design) don't
  // have theirs cut off by the chart's edge.
  const xs = scatter.points.map((p) => p.x)
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2
  const towardsRight = (x: number) => (scatter.x.direction === 'lower' ? x < middle : x > middle)
  const medians = [
    ...(scatter.medianX === null ? [] : [{ xAxis: scatter.medianX }]),
    ...(scatter.medianY === null ? [] : [{ yAxis: scatter.medianY }]),
  ]
  return {
    animation: false,
    textStyle: { color: tokens.text, fontFamily: tokens.font },
    grid: { left: 64, right: 24, top: 16, bottom: 56 },
    tooltip: {
      trigger: 'item',
      backgroundColor: tokens.surface,
      borderColor: tokens.border,
      textStyle: { color: tokens.text },
      formatter: (p: { dataIndex: number }) => {
        const point = scatter.points[p.dataIndex]
        return point ? tooltipHtml(point, scatter, kinds) : ''
      },
    },
    xAxis: axis(scatter.x, units.x, 32),
    yAxis: axis(scatter.y, units.y, 44),
    series: [
      {
        type: 'scatter',
        symbolSize: 9,
        cursor: 'pointer', // a click opens the player
        itemStyle: { color: tokens.series[0], opacity: 0.75 },
        emphasis: { scale: 1.4, label: { show: true } },
        label: {
          position: 'right',
          fontSize: 11,
          color: tokens.text,
          formatter: '{b}',
        },
        // Overlapping names are hidden, except the viewed player's.
        labelLayout: (params: { dataIndex: number }) => ({
          hideOverlap: scatter.points[params.dataIndex]?.focus !== true,
        }),
        data: scatter.points.map((p) => ({
          name: p.name,
          value: [p.x, p.y],
          label: {
            show: p.labelled,
            position: towardsRight(p.x) ? 'left' : 'right',
            ...(p.focus ? { fontWeight: 700 } : {}),
          },
          ...(p.focus ? focusStyle(p, tokens) : p.labelled ? { itemStyle: { opacity: 1 } } : {}),
        })),
        markLine: {
          silent: true,
          symbol: 'none',
          label: { show: false },
          lineStyle: { color: tokens.baseline, type: 'dashed', width: 1 },
          data: medians,
        },
      },
    ],
  }
}
