/** Chart colours, read from the CSS tokens (tokens.css) so charts follow the theme. */
export type ChartTokens = {
  font: string
  text: string
  muted: string
  surface: string
  border: string
  grid: string
  baseline: string
  neutral: string
  sections: string[]
  series: string[]
}

const FALLBACK = '#888888'

export function readChartTokens(element: Element = document.documentElement): ChartTokens {
  const style = getComputedStyle(element)
  const get = (name: string) => style.getPropertyValue(name).trim() || FALLBACK
  return {
    // ECharts measures text itself, so it needs the real font stack, not 'inherit'.
    font: style.getPropertyValue('--font').trim() || 'sans-serif',
    text: get('--text'),
    muted: get('--text-muted'),
    surface: get('--surface'),
    border: get('--border'),
    grid: get('--grid'),
    baseline: get('--baseline'),
    neutral: get('--bar-neutral'),
    sections: [1, 2, 3, 4, 5].map((i) => get(`--section-${i}`)),
    series: [1, 2, 3].map((i) => get(`--series-${i}`)),
  }
}
