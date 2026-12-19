import type { ComponentType } from 'react'

import type { Schemas } from '../api/client'

/** Everything a profile panel needs; panels fetch their own data from it. Every chart on a
 * profile is a panel, so tabs (and, in 4g, custom layouts) are just lists of panel ids. */
export type PanelContext = {
  player: Schemas['PlayerOut']
  scope: string
  /** A custom group threshold (≥ 90), or undefined for the stored one. */
  minMinutes: number | undefined
  /** Another position he's ranked against (viewmodels/rankGroup), or undefined for his own. */
  against: string | undefined
}

export type PanelDef = {
  title: string
  Component: ComponentType<PanelContext>
  /** Width on wide screens, in a 3-column grid: full row, 2 columns or 1. */
  size: 'full' | 'wide' | 'narrow'
}
