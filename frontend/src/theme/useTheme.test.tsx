import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { useTheme } from './theme'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('useTheme', () => {
  it('switches the page theme before the re-render, so charts read the new colours', () => {
    window.localStorage.setItem('scout.theme', 'light')
    const seen: string[] = []
    let toggle = () => {}
    function Probe() {
      const theme = useTheme()
      toggle = theme.toggle
      // What a chart's useMemo sees when it reads the CSS tokens during this render.
      seen.push(`${theme.mode}:${document.documentElement.dataset.theme ?? ''}`)
      return null
    }
    render(<Probe />)
    act(() => toggle())
    expect(seen.at(-1)).toBe('dark:dark')
    expect(window.localStorage.getItem('scout.theme')).toBe('dark')
  })
})
