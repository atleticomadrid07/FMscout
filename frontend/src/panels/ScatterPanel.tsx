import { Link, useSearchParams } from 'react-router'

import { ScatterBoard } from '../components/ScatterBoard'
import { ErrorNote, Loading } from '../components/Status'
import { withScope } from '../state/scope'
import styles from './Panel.module.css'
import type { PanelContext } from './types'
import { useProfileGroup } from './useProfileGroup'

/** The player among his group on scatters of chosen stats, as many as on the Groups page
 * (slice 4d-2). URL: `plots=npxg:xa,shots:sca`, so they survive a reload, back and a shared
 * link. The group is the one the profile ranks him against (D-023). */
export function ScatterPanel(context: PanelContext) {
  const [params, setParams] = useSearchParams()
  const group = useProfileGroup(context)
  const { player } = context

  const heading = <h2 className={styles.title}>Scatter</h2>
  if (group.error) return <ErrorNote error={group.error} />
  if (group.role === null) {
    return (
      <>
        {heading}
        <p className={styles.caption}>
          He has no position group: pick a template on the Overview tab to compare him with one.
        </p>
      </>
    )
  }
  if (!group.ready || !group.focus) return <Loading />
  return (
    <>
      <div className={styles.head}>
        {heading}
        <Link
          to={withScope(`/groups/${group.role}`, context.scope, {
            tab: 'scatter',
            min: context.minMinutes,
          })}
        >
          All {group.role}s on the Groups page
        </Link>
      </div>
      <ScatterBoard
        role={group.role}
        templateCodes={group.codes}
        metrics={group.metrics}
        plotsParam={params.get('plots')}
        scope={context.scope}
        minMinutes={context.minMinutes}
        focus={group.focus}
        onPlots={(plots) =>
          setParams((current) => {
            const next = new URLSearchParams(current)
            if (plots === null) next.delete('plots')
            else next.set('plots', plots)
            return next
          })
        }
        intro={`${player.name} among the ${group.role}s. Top right is better on both stats (an axis marked ↓ is reversed: lower is better). Dashed lines are the group’s medians. Click another dot to open that player.`}
      />
    </>
  )
}
