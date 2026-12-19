import { useEffect, useRef } from 'react'

import { echarts, type EChartsOption } from './echarts'

/** One ECharts instance: created on mount, updated when `option` changes, resized with its
 * box, disposed on unmount. `label` is the accessible description of the whole chart. */
export function EChart({
  option,
  height,
  label,
}: {
  option: EChartsOption
  height: number
  label: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<ReturnType<typeof echarts.init> | null>(null)

  useEffect(() => {
    if (!box.current) return
    const instance = echarts.init(box.current, null, { renderer: 'svg' })
    chart.current = instance
    const observer = new ResizeObserver(() => instance.resize())
    observer.observe(box.current)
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
