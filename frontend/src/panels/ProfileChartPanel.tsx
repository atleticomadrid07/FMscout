import { keepPreviousData } from '@tanstack/react-query'
import { ToggleGroup } from 'radix-ui'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'

import { $api } from '../api/client'
import { EChart } from '../charts/EChart'
import { pizzaOption, radarMissing, radarOption } from '../charts/profileOptions'
import { readChartTokens } from '../charts/tokens'
import { ErrorNote, Loading } from '../components/Status'
import { useThemeMode } from '../theme/ThemeContext'
import { profileItems } from '../viewmodels/profileChart'
import styles from './Panel.module.css'
import type { PanelContext } from './types'

type Shape = 'pizza' | 'radar'

/** The player's percentiles on a position template, as a pizza (default) or a polygon.
 * URL: `shape=radar`, `tpl=builtin:ST` (default: his own position's template). */
export function ProfileChartPanel({ player, scope, minMinutes }: PanelContext) {
  const [params, setParams] = useSearchParams()
  const shape: Shape = params.get('shape') === 'radar' ? 'radar' : 'pizza'
  const tpl = params.get('tpl') ?? undefined
  const theme = useThemeMode()
  const templates = $api.useQuery('get', '/api/v1/templates', {}, { staleTime: Infinity })
  const needsTemplate = player.peer_role === null && tpl === undefined
  const view = $api.useQuery(
    'get',
    '/api/v1/players/{player_id}/template',
    {
      params: {
        path: { player_id: player.id },
        query: { scope, template: tpl, min_minutes: minMinutes },
      },
    },
    { enabled: !needsTemplate, placeholderData: keepPreviousData },
  )

  function set(name: string, value: string | null) {
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (value === null) next.delete(name)
      else next.set(name, value)
      return next
    })
  }

  const items = useMemo(() => (view.data ? profileItems(view.data.sections) : []), [view.data])
  const option = useMemo(() => {
    void theme // re-read the CSS tokens when the theme changes
    const tokens = readChartTokens()
    return shape === 'pizza' ? pizzaOption(items, tokens) : radarOption(items, tokens, player.name)
  }, [items, shape, theme, player.name])

  const current = view.data?.template
  return (
    <>
      <div className={styles.head}>
        <h2 className={styles.title}>Percentile profile</h2>
        <div className={styles.controls}>
          <label>
            <span className="visually-hidden">Template</span>
            <select
              value={tpl ?? current?.id ?? ''}
              onChange={(e) => {
                const own = player.peer_role ? `builtin:${player.peer_role}` : null
                set('tpl', e.target.value === own ? null : e.target.value)
              }}
            >
              {needsTemplate && <option value="">Choose a template…</option>}
              {templates.data?.templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} template
                </option>
              ))}
            </select>
          </label>
          <ToggleGroup.Root
            type="single"
            className={styles.toggle}
            value={shape}
            onValueChange={(value) => value && set('shape', value === 'pizza' ? null : value)}
            aria-label="Chart shape"
          >
            <ToggleGroup.Item value="pizza">Pizza</ToggleGroup.Item>
            <ToggleGroup.Item value="radar">Polygon</ToggleGroup.Item>
          </ToggleGroup.Root>
        </div>
      </div>
      {needsTemplate && (
        <p className={styles.caption}>He has no position group: pick a template to draw.</p>
      )}
      {view.isError && <ErrorNote error={view.error} />}
      {!needsTemplate && view.isPending && <Loading />}
      {view.data && (
        <>
          {!view.data.template.same_group && view.data.group && (
            <p className={styles.note}>
              {view.data.template.label} template, but percentiles are still against his own group (
              {view.data.group.role}).
            </p>
          )}
          <EChart
            option={option}
            height={shape === 'pizza' ? 500 : 460}
            label={`${shape === 'pizza' ? 'Pizza' : 'Polygon'} chart of ${player.name}'s percentiles on the ${view.data.template.label} template`}
          />
          <p className={styles.caption}>
            {view.data.group
              ? `Percentiles vs ${view.data.group.size} ${view.data.group.role}s with ≥ ${view.data.group.min_minutes} min${view.data.group.stored ? '' : ' (custom threshold)'}${view.data.group.small_sample ? ' · ⚠ small sample' : ''}. `
              : 'Not ranked, so no percentiles. '}
            Longer = better (↓ marks a flipped stat). Hover a{' '}
            {shape === 'pizza' ? 'wedge' : 'point'} for the value.
          </p>
          {shape === 'radar' && radarMissing(items).length > 0 && (
            <p className={styles.caption}>
              Not on the polygon (no percentile):{' '}
              {radarMissing(items)
                .map((i) => `${i.label} (${i.reason})`)
                .join(', ')}
              .
            </p>
          )}
        </>
      )}
    </>
  )
}
