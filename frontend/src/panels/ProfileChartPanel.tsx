import { keepPreviousData } from '@tanstack/react-query'
import { ToggleGroup } from 'radix-ui'
import { useId, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import { $api } from '../api/client'
import { EChart, type ClickAnchor } from '../charts/EChart'
import { clickedItem, pizzaOption, radarMissing, radarOption } from '../charts/profileOptions'
import { readChartTokens } from '../charts/tokens'
import { MetricPicker } from '../components/MetricPicker'
import { ErrorNote, Loading } from '../components/Status'
import { useThemeMode } from '../theme/ThemeContext'
import { profileItems } from '../viewmodels/profileChart'
import { chosenTemplate, templatesFor } from '../viewmodels/rankGroup'
import {
  appliesToRole,
  formatSwaps,
  parseSwaps,
  swappedSections,
  templateSlots,
  validSwaps,
  withSwap,
  type Swaps,
} from '../viewmodels/templateSwaps'
import styles from './Panel.module.css'
import type { PanelContext } from './types'

type Shape = 'pizza' | 'radar'
/** The open picker: which slot, and what it hangs from (a chip, or the clicked point). */
type Picking = { original: string; anchor: { current: ClickAnchor } }

const SECTION_COLOURS = 5 // --section-1..5
const NO_SWAPS: Swaps = new Map()

/** The player's percentiles on a position template, as a pizza (default) or a polygon, with
 * any stat swapped for another. URL: `shape=radar`, `tpl=builtin:ST` (default: his own
 * position's template), `swap=npxg:xg` (see viewmodels/templateSwaps). */
export function ProfileChartPanel({ player, scope, minMinutes, against }: PanelContext) {
  const [params, setParams] = useSearchParams()
  const shape: Shape = params.get('shape') === 'radar' ? 'radar' : 'pizza'
  const tpl = params.get('tpl')
  const swapParam = params.get('swap')
  const theme = useThemeMode()
  const [editing, setEditing] = useState(false)
  const [picking, setPicking] = useState<Picking | null>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const chipsId = useId()

  const templates = $api.useQuery('get', '/api/v1/templates', {}, { staleTime: Infinity })
  const metrics = $api.useQuery('get', '/api/v1/metrics', {}, { staleTime: Infinity })
  const options = templatesFor(player, templates.data?.templates ?? [])
  const template = chosenTemplate(player, templates.data?.templates ?? [], tpl)
  const needsTemplate =
    player.peer_role === null && (tpl === null || (templates.data !== undefined && !template))
  const byCode = useMemo(
    () => new Map(metrics.data?.metrics.map((m) => [m.code, m])),
    [metrics.data],
  )
  const ready = template !== undefined && metrics.data !== undefined
  const swaps = useMemo(
    () => (template ? validSwaps(parseSwaps(swapParam), template, byCode) : NO_SWAPS),
    [swapParam, template, byCode],
  )
  const edited = swaps.size > 0
  const slots = template ? templateSlots(template, swaps) : []

  // With a template or swaps in the URL, wait until they're checked: they decide what to ask.
  const undecided =
    (tpl !== null && !template) ||
    (swapParam !== null && !ready && !templates.isError && !metrics.isError)
  const view = $api.useQuery(
    'get',
    '/api/v1/players/{player_id}/template',
    {
      params: {
        path: { player_id: player.id },
        query: {
          scope,
          template: tpl === null ? undefined : template?.id,
          min_minutes: minMinutes,
          against,
        },
      },
    },
    {
      enabled: !needsTemplate && !undecided && !edited,
      placeholderData: keepPreviousData,
    },
  )
  // Every stat, not just the chosen ones: the same request as the Stats tab, so it's made
  // once and each swap redraws without one. Fetched as soon as the user starts editing, so
  // the first swap doesn't wait either.
  const stats = $api.useQuery(
    'get',
    '/api/v1/players/{player_id}/stats',
    {
      params: {
        path: { player_id: player.id },
        query: { scope, min_minutes: minMinutes, against },
      },
    },
    { enabled: edited || editing || picking !== null, placeholderData: keepPreviousData },
  )
  const check = $api.useQuery(
    'get',
    '/api/v1/templates/check',
    {
      params: {
        query: { role: template?.peer_role ?? '', metrics: slots.map((s) => s.shown).join(',') },
      },
    },
    { enabled: edited, staleTime: Infinity },
  )

  const source = edited ? stats : view
  const items = useMemo(() => {
    if (!edited) return view.data ? profileItems(view.data.sections) : []
    if (!template || !stats.data) return []
    return profileItems(swappedSections(template, swaps, stats.data.stats, byCode))
  }, [edited, view.data, template, stats.data, swaps, byCode])
  const option = useMemo(() => {
    void theme // re-read the CSS tokens when the theme changes
    const tokens = readChartTokens()
    return shape === 'pizza' ? pizzaOption(items, tokens) : radarOption(items, tokens, player.name)
  }, [items, shape, theme, player.name])

  /** Several parameters at once: separate setParams calls in one event overwrite each other. */
  function update(changes: Record<string, string | null>) {
    setParams((current) => {
      const next = new URLSearchParams(current)
      for (const [name, value] of Object.entries(changes)) {
        if (value === null) next.delete(name)
        else next.set(name, value)
      }
      return next
    })
  }

  function pick(original: string, shown: string) {
    if (!template) return
    const next = validSwaps(withSwap(swaps, original, shown), template, byCode)
    update({ swap: formatSwaps(next) })
    setPicking(null)
  }

  const group = source.data?.group
  const label = template?.label ?? view.data?.template.label
  const missing = radarMissing(items)
  const slot = slots.find((s) => s.original === picking?.original)
  const current = slot && byCode.get(slot.shown)
  const original = slot && byCode.get(slot.original)

  return (
    <>
      <div className={styles.head}>
        <h2 className={styles.title}>
          Percentile profile
          {edited && <span className={styles.edited}>edited</span>}
        </h2>
        <div className={styles.controls}>
          <label>
            <span className="visually-hidden">Template</span>
            <select
              value={template?.id ?? ''}
              onChange={(e) => {
                // Swaps were picked for the old position's chart, so they go with it. The group
                // follows the new template again (D-023).
                const chosen = options.find((t) => t.id === e.target.value)
                const own = chosen?.peer_role === player.peer_role
                update({ tpl: own ? null : e.target.value, swap: null, against: null })
              }}
            >
              {!template && <option value="">Choose a template…</option>}
              {options.map((t) => (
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
            onValueChange={(value) => value && update({ shape: value === 'pizza' ? null : value })}
            aria-label="Chart shape"
          >
            <ToggleGroup.Item value="pizza">Pizza</ToggleGroup.Item>
            <ToggleGroup.Item value="radar">Polygon</ToggleGroup.Item>
          </ToggleGroup.Root>
          {ready && (
            <button
              ref={editButton}
              type="button"
              className={styles.button}
              aria-expanded={editing}
              aria-controls={chipsId}
              onClick={() => setEditing((on) => !on)}
            >
              Edit stats
            </button>
          )}
          {edited && (
            <button type="button" className={styles.button} onClick={() => update({ swap: null })}>
              Reset all
            </button>
          )}
        </div>
      </div>
      {needsTemplate && (
        <p className={styles.caption}>He has no position group: pick a template to draw.</p>
      )}
      {templates.isError && <ErrorNote error={templates.error} />}
      {metrics.isError && <ErrorNote error={metrics.error} />}
      {source.isError && <ErrorNote error={source.error} />}
      {!needsTemplate && source.isPending && <Loading />}
      {source.data && (
        <>
          {template && group && template.peer_role !== group.role && (
            <p className={styles.note}>
              {label} template, ranked against {group.role}s.
            </p>
          )}
          <EChart
            option={option}
            height={shape === 'pizza' ? 500 : 460}
            label={`${shape === 'pizza' ? 'Pizza' : 'Polygon'} chart of ${player.name}'s percentiles on the ${edited ? 'edited ' : ''}${label} template`}
            onClick={(click, anchor) => {
              const item = clickedItem(click, items)
              const clicked = slots.find((s) => s.shown === item?.metric)
              if (ready && clicked) {
                setPicking({ original: clicked.original, anchor: { current: anchor } })
              }
            }}
          />
          <p className={styles.caption}>
            {group
              ? `Percentiles vs ${group.size} ${group.role}s with ≥ ${group.min_minutes} min${group.stored ? '' : ' (custom threshold)'}${group.small_sample ? ' · ⚠ small sample' : ''}${source.data.outside_group ? ', outside his position' : ''}. `
              : 'Not ranked, so no percentiles. '}
            Longer = better (↓ marks a flipped stat). Hover a{' '}
            {shape === 'pizza' ? 'wedge' : 'label'} for the value, click it to swap the stat.
          </p>
          {shape === 'radar' && missing.length > 0 && (
            <p className={styles.caption}>
              Not on the polygon (no percentile):{' '}
              {missing.map((i) => `${i.label} (${i.reason})`).join(', ')}.
            </p>
          )}
        </>
      )}
      {edited && check.isError && (
        <p className={styles.caption}>Couldn’t check these stats for warnings.</p>
      )}
      {edited && check.data && check.data.findings.length > 0 && (
        <ul className={styles.warnings} aria-label="Warnings">
          {check.data.findings.map((f) => (
            <li key={`${f.rule}-${f.metric}`}>⚠ {f.message}.</li>
          ))}
        </ul>
      )}
      {editing && ready && (
        <ul id={chipsId} className={styles.chips} aria-label="Stats on the chart">
          {slots.map((s) => {
            const section = template.sections.findIndex((x) => x.name === s.section)
            const swapped = s.shown !== s.original
            return (
              <li key={s.original}>
                <button
                  type="button"
                  className={`${styles.chip} ${swapped ? styles.chipSwapped : ''}`}
                  aria-haspopup="dialog"
                  title={
                    swapped ? `${s.section} · replaces ${byCode.get(s.original)?.label}` : s.section
                  }
                  onClick={(e) =>
                    setPicking({ original: s.original, anchor: { current: e.currentTarget } })
                  }
                >
                  <span
                    className={styles.dot}
                    style={{ background: `var(--section-${(section % SECTION_COLOURS) + 1})` }}
                  />
                  {byCode.get(s.shown)?.label}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {picking && template && current && original && (
        <MetricPicker
          key={picking.original}
          metrics={[...byCode.values()].filter((m) => appliesToRole(m, template.peer_role))}
          shown={new Set(slots.map((s) => s.shown))}
          current={current}
          original={original}
          anchor={picking.anchor}
          onPick={(code) => pick(picking.original, code)}
          onClose={() => setPicking(null)}
          returnFocus={() => {
            const from = picking.anchor.current
            if (from instanceof HTMLElement) from.focus()
            else editButton.current?.focus()
          }}
        />
      )}
    </>
  )
}
