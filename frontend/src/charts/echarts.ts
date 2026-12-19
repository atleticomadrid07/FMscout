/** ECharts with only the pieces we use (keeps the bundle small); SVG renderer for crisp
 * text and theme-friendly output. */
import { BarChart, RadarChart } from 'echarts/charts'
import {
  LegendComponent,
  PolarComponent,
  RadarComponent,
  TooltipComponent,
} from 'echarts/components'
import * as echarts from 'echarts/core'
import { SVGRenderer } from 'echarts/renderers'

echarts.use([
  BarChart,
  RadarChart,
  PolarComponent,
  RadarComponent,
  TooltipComponent,
  LegendComponent,
  SVGRenderer,
])

export { echarts }
export type EChartsOption = echarts.EChartsCoreOption
