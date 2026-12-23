/** ECharts with only the pieces we use (keeps the bundle small); SVG renderer for crisp
 * text and theme-friendly output. */
import { BarChart, RadarChart, ScatterChart } from 'echarts/charts'
import {
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  PolarComponent,
  RadarComponent,
  TooltipComponent,
} from 'echarts/components'
import * as echarts from 'echarts/core'
import { LabelLayout } from 'echarts/features'
import { SVGRenderer } from 'echarts/renderers'

echarts.use([
  BarChart,
  RadarChart,
  ScatterChart,
  GridComponent,
  MarkLineComponent,
  LabelLayout,
  PolarComponent,
  RadarComponent,
  TooltipComponent,
  LegendComponent,
  SVGRenderer,
])

export { echarts }
export type EChartsOption = echarts.EChartsCoreOption
