import { createContext, useContext } from 'react'

import type { ThemeMode } from './theme'

/** The current theme, for components that draw with colours outside CSS (charts). */
export const ThemeContext = createContext<ThemeMode>('light')

export function useThemeMode(): ThemeMode {
  return useContext(ThemeContext)
}
