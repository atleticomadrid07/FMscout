import { useEffect, useRef } from 'react'

import { echarts, type EChartsOption } from './echarts'

/** What was clicked, as ECharts reports it (the fields we use). */
export type ChartClick = {
  componentType?: string
  seriesType?: string
  dataIndex?: number
  name?: string
  value?: unknown
}
/** Where, as something a popover can be anchored to (it follows the chart on scroll). */
export type ClickAnchor = { getBoundingClientRect: () => DOMRect }

/** One ECharts instance: created on mount, updated when `option` changes, resized with its
 * box, disposed on unmount. `label` is the accessible description of the whole chart.
 * `onClick` is a shortcut for the mouse: whatever it does needs a keyboard route elsewhere. */
export function EChart({
  option,
  height,
  label,
  onClick,
}: {
  option: EChartsOption
  height: number
  label: string
  onClick?: (click: ChartClick, anchor: ClickAnchor) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<ReturnType<typeof echarts.init> | null>(null)

  // The chart outlives renders, so its one listener calls the latest handler.
  const clickHandler = useRef(onClick)
  useEffect(() => {
    clickHandler.current = onClick
  }, [onClick])

  useEffect(() => {
    const element = box.current
    if (!element) return
    const instance = echarts.init(element, null, { renderer: 'svg' })
    chart.current = instance
    instance.on('click', (params) => {
      const { offsetX = 0, offsetY = 0 } = params.event ?? {}
      clickHandler.current?.(params as ChartClick, {
        getBoundingClientRect: () => {
          const { left, top } = element.getBoundingClientRect()
          return new DOMRect(left + offsetX, top + offsetY, 0, 0)
        },
      })
    })
    const observer = new ResizeObserver(() => instance.resize())
    observer.observe(element)
    return () => {
      observer.disconnect()
      instance.dispose()
      chart.current = null
    }
  }, [])

  useEffect(() => {
    chart.current?.setOption(option, { notMerge: true })
  }, [option])

  return <div ref={box} role="img" aria-label={label} style={{ width: '100%', height }} />
}
