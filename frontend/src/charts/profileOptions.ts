/** ECharts options for one player's profile chart (pure: tokens and items in, option out).
 * Pizza: one wedge per metric, length = display percentile, coloured by template section.
 * Radar: the same percentiles as a polygon. Missing percentiles draw nothing (never 0). */
import { axisLabel, tooltipLines, type ProfileItem } from '../viewmodels/profileChart'
import type { EChartsOption } from './echarts'
import type { ChartTokens } from './tokens'

const MISSING = '-' // ECharts' "no value": no bar

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

function tooltipHtml(item: ProfileItem | undefined): string {
  if (!item) return ''
  const [title, ...rest] = tooltipLines(item)
  return `<strong>${escapeHtml(title ?? '')}</strong><br/>${rest.map(escapeHtml).join('<br/>')}`
}

function sectionColour(tokens: ChartTokens, index: number): string {
  return tokens.sections[index % tokens.sections.length] ?? tokens.muted
}

export function pizzaOption(items: ProfileItem[], tokens: ChartTokens): EChartsOption {
  const sections = [...new Map(items.map((i) => [i.sectionIndex, i.section]))]
  const base = { type: 'bar', coordinateSystem: 'polar', barGap: '-100%', barCategoryGap: '6%' }
  return {
    animation: false,
    textStyle: { color: tokens.text, fontFamily: tokens.font },
    tooltip: {
      trigger: 'item',
      backgroundColor: tokens.surface,
      borderColor: tokens.border,
      textStyle: { color: tokens.text },
      formatter: (p: { dataIndex: number }) => tooltipHtml(items[p.dataIndex]),
    },
    legend: {
      bottom: 0,
      data: sections.map(([, name]) => name),
      itemGap: 16,
      textStyle: { color: tokens.text, fontFamily: tokens.font },
      selectedMode: false,
    },
    polar: { center: ['50%', '47%'], radius: ['12%', '64%'] },
    angleAxis: {
      type: 'category',
      data: items.map(axisLabel),
      // Centre the first wedge at the top, so the top and bottom labels don't collide.
      startAngle: 90 + 180 / Math.max(items.length, 1),
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: { color: tokens.text, fontSize: 11, lineHeight: 14, width: 96, overflow: 'break' },
    },
    radiusAxis: {
      min: 0,
      max: 100,
      interval: 25,
      axisLabel: { show: false },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: tokens.grid, type: 'dashed' } },
    },
    series: [
      {
        // Track: the full wedge in a recessive tone, so short wedges still show their slot.
        ...base,
        name: 'track',
        silent: true,
        tooltip: { show: false },
        data: items.map(() => 100),
        itemStyle: { color: tokens.grid, opacity: 0.35 },
      },
      ...sections.map(([index, name]) => ({
        ...base,
        name,
        stack: 'pizza',
        itemStyle: {
          color: sectionColour(tokens, index),
          borderColor: tokens.surface,
          borderWidth: 2,
        },
        data: items.map((item) =>
          item.sectionIndex !== index || item.pct === null
            ? MISSING
            : {
                value: item.pct.value,
                itemStyle: item.pct.neutral ? { color: tokens.neutral } : undefined,
              },
        ),
      })),
    ],
  }
}

/** A radar can't leave a gap (a missing value would be drawn at 0), so stats without a
 * percentile are left off the polygon; `radarMissing` lists them for the caption. */
export function radarMissing(items: ProfileItem[]): ProfileItem[] {
  return items.filter((i) => i.pct === null)
}

export function radarOption(
  items: ProfileItem[],
  tokens: ChartTokens,
  name: string,
): EChartsOption {
  // ECharts lays radar axes out anticlockwise; reorder so the polygon reads clockwise from the
  // top like the pizza, and switching between them keeps every stat in place.
  const present = items.filter((i) => i.pct !== null)
  const drawn = present.length > 1 ? [present[0]!, ...present.slice(1).reverse()] : present
  return {
    animation: false,
    textStyle: { color: tokens.text, fontFamily: tokens.font },
    tooltip: {
      trigger: 'item',
      backgroundColor: tokens.surface,
      borderColor: tokens.border,
      textStyle: { color: tokens.text },
      formatter: () =>
        `<strong>${escapeHtml(name)}</strong><br/>` +
        present.map((i) => `${escapeHtml(i.label)}: ${i.pctText}`).join('<br/>'),
    },
    radar: {
      center: ['50%', '50%'],
      radius: '62%',
      shape: 'polygon',
      splitNumber: 4,
      indicator: drawn.map((item) => ({ name: axisLabel(item), min: 0, max: 100 })),
      axisName: { color: tokens.text, fontSize: 11, lineHeight: 14 },
      splitLine: { lineStyle: { color: tokens.grid } },
      splitArea: { show: false },
      axisLine: { lineStyle: { color: tokens.grid } },
    },
    series: [
      {
        type: 'radar',
        symbolSize: 8,
        lineStyle: { width: 2, color: tokens.series[0] },
        itemStyle: { color: tokens.series[0], borderColor: tokens.surface, borderWidth: 2 },
        areaStyle: { color: tokens.series[0], opacity: 0.2 },
        data: [{ name, value: drawn.map((i) => i.pct?.value ?? 0) }],
      },
    ],
  }
}
