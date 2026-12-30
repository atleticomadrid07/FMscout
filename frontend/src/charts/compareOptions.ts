/** ECharts options for the Compare page's radar (pure: rows, players and tokens in). One
 * polygon per player, outward = better; an outsider's outline is dashed and his name says so. */
import type { ComparePlayer, CompareRow } from '../viewmodels/compareView'
import type { EChartsOption } from './echarts'
import { escapeHtml } from './profileOptions'
import type { ChartTokens } from './tokens'

/** `name`: as on the chart (seriesNames, which sees every player, so repeats are told apart). */
export type RadarPlayer = { player: ComparePlayer; name: string; column: number; colour: number }

const AREA_OPACITY = { layered: 0.12, single: 0.2 }

const WRAP_AT = 12 // characters per line on a small multiple's axis labels

function axisName(row: CompareRow, compact: boolean): string {
  const name = `${row.metric.label}${row.metric.direction === 'lower' ? ' ↓' : ''}`
  return compact ? wrapLabel(name, WRAP_AT) : name
}

/** Breaks a label at spaces into lines of about `width` characters: a small radar has no room
 * for "Touches in opposition box" on one line, and ECharts doesn't wrap axis names itself. */
export function wrapLabel(text: string, width: number): string {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && `${last} ${word}`.length <= width)
      lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines.join('\n')
}

/** `drawn`: the stats every player has a percentile on (radarRows), in axis order. `players`:
 * whom to draw, with their table column (for the cells) and colour slot. `compact` is a small
 * multiple: smaller labels, no legend (the card's title names him). */
export function compareRadarOption(
  drawn: readonly CompareRow[],
  players: readonly RadarPlayer[],
  tokens: ChartTokens,
  compact = false,
): EChartsOption {
  const colour = (slot: number) => tokens.series[slot % tokens.series.length] ?? tokens.muted
  const names = players.map((p) => p.name)
  return {
    animation: false,
    textStyle: { color: tokens.text, fontFamily: tokens.font },
    legend: compact
      ? undefined
      : { bottom: 0, data: names, textStyle: { color: tokens.text }, itemGap: 16 },
    tooltip: {
      trigger: 'item',
      backgroundColor: tokens.surface,
      borderColor: tokens.border,
      textStyle: { color: tokens.text },
      formatter: (p: { seriesIndex?: number }) => {
        const who = players[p.seriesIndex ?? -1]
        if (!who) return ''
        return (
          `<strong>${escapeHtml(names[p.seriesIndex ?? 0] ?? '')}</strong><br/>` +
          drawn
            .map((row) => `${escapeHtml(row.metric.label)}: ${row.cells[who.column]?.rank ?? '—'}`)
            .join('<br/>')
        )
      },
    },
    radar: {
      center: ['50%', compact ? '52%' : '48%'],
      radius: compact ? '52%' : '62%',
      shape: 'polygon',
      splitNumber: 4,
      indicator: drawn.map((row) => ({ name: axisName(row, compact), min: 0, max: 100 })),
      axisName: { color: tokens.text, fontSize: compact ? 9 : 11, lineHeight: compact ? 11 : 14 },
      splitLine: { lineStyle: { color: tokens.grid } },
      splitArea: { show: false },
      axisLine: { lineStyle: { color: tokens.grid } },
    },
    series: players.map((p, i) => ({
      type: 'radar',
      name: names[i],
      symbolSize: compact ? 5 : 7,
      lineStyle: {
        width: 2,
        color: colour(p.colour),
        type: p.player.outside_group ? 'dashed' : 'solid',
      },
      itemStyle: { color: colour(p.colour), borderColor: tokens.surface, borderWidth: 1.5 },
      areaStyle: {
        color: colour(p.colour),
        opacity: players.length > 1 ? AREA_OPACITY.layered : AREA_OPACITY.single,
      },
      data: [
        {
          name: names[i],
          value: drawn.map((row) => row.cells[p.column]?.pct ?? 0), // drawn rows have every pct
        },
      ],
    })),
  }
}
