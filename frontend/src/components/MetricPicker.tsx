/** Pick a stat to show in a chart slot (slice 4c-2): a popover with a search box and the
 * stats by category. Type, ↑ ↓, Enter, or the mouse; Escape closes. Same ARIA combobox
 * pattern as the player search. */
import { Popover } from 'radix-ui'
import { useEffect, useId, useState, type KeyboardEvent, type RefObject } from 'react'

import { groupByCategory } from '../viewmodels/statLine'
import type { Metric } from '../viewmodels/templateSwaps'
import { DirectionMark, ModelBadge, OutcomeBadge } from './Badges'
import styles from './MetricPicker.module.css'

type Props = {
  /** Stats the position has, whether or not they're on the chart. */
  metrics: readonly Metric[]
  /** Codes on the chart now: listed, but not pickable. */
  shown: ReadonlySet<string>
  /** What a shown stat is marked with; default "on the chart". */
  takenLabel?: string
  current: Metric
  /** The template's own stat for this slot. */
  original: Metric
  anchor: RefObject<{ getBoundingClientRect: () => DOMRect } | null>
  onPick: (code: string) => void
  onClose: () => void
  /** Where the keyboard goes after closing. */
  returnFocus: () => void
}

export function MetricPicker({ anchor, onClose, returnFocus, ...list }: Props) {
  return (
    <Popover.Root open onOpenChange={(open) => !open && onClose()}>
      <Popover.Anchor virtualRef={anchor} />
      <Popover.Portal>
        <Popover.Content
          className={styles.popover}
          aria-label={`Replace ${list.current.label}`}
          sideOffset={6}
          collisionPadding={12}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            // Unless the user closed it by clicking into something else.
            if (document.activeElement === document.body) returnFocus()
          }}
        >
          <PickerList {...list} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function PickerList({
  metrics,
  shown,
  current,
  original,
  onPick,
  takenLabel = 'on the chart',
}: Pick<Props, 'metrics' | 'shown' | 'current' | 'original' | 'onPick' | 'takenLabel'>) {
  const id = useId()
  const [text, setText] = useState('')
  const [active, setActive] = useState<string | null>(null)
  const query = text.trim().toLowerCase()
  const groups = groupByCategory(
    metrics
      .filter((m) => m.label.toLowerCase().includes(query))
      .map((m) => ({ metric: m.code, info: m })),
    metrics,
  )
  const pickable = groups.flatMap((g) => g.lines.map((l) => l.metric)).filter((c) => !shown.has(c))
  // While searching, Enter takes the first match unless another is highlighted.
  const highlighted =
    active !== null && pickable.includes(active) ? active : query ? (pickable[0] ?? null) : null
  const optionId = (code: string) => `${id}-${code}`

  useEffect(() => {
    if (active !== null) {
      document.getElementById(`${id}-${active}`)?.scrollIntoView?.({ block: 'nearest' })
    }
  }, [active, id])

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (pickable.length === 0) return
      const at = highlighted === null ? -1 : pickable.indexOf(highlighted)
      const next = event.key === 'ArrowDown' ? at + 1 : at <= 0 ? pickable.length - 1 : at - 1
      setActive(pickable[next % pickable.length] ?? null)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (highlighted !== null) onPick(highlighted)
    }
  }

  return (
    <>
      <div className={styles.head}>
        <label htmlFor={`${id}-input`}>
          Replace <strong>{current.label}</strong> with
        </label>
        <input
          id={`${id}-input`}
          className={styles.input}
          type="search"
          placeholder="e.g. tackles"
          autoComplete="off"
          role="combobox"
          aria-expanded
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={highlighted === null ? undefined : optionId(highlighted)}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setActive(null)
          }}
          onKeyDown={onKeyDown}
        />
        {/* After the input, so opening the picker puts the focus in the search. */}
        {current.code !== original.code && (
          <button type="button" className={styles.restore} onClick={() => onPick(original.code)}>
            Restore {original.label}
          </button>
        )}
      </div>
      {groups.length === 0 && <p className={styles.empty}>No stats match “{text.trim()}”.</p>}
      <div id={`${id}-list`} role="listbox" aria-label="Stats" className={styles.list}>
        {groups.map(({ category, lines }) => (
          <div key={category} role="group" aria-label={category}>
            <div className={styles.category} aria-hidden>
              {category}
            </div>
            {lines.map(({ metric: code, info }) => {
              const taken = shown.has(code)
              return (
                <div
                  key={code}
                  id={optionId(code)}
                  role="option"
                  aria-selected={code === highlighted}
                  aria-disabled={taken}
                  className={`${styles.option} ${code === highlighted ? styles.active : ''}`}
                  title={info.description}
                  onMouseDown={(e) => e.preventDefault()} // keep the focus in the search box
                  onClick={() => !taken && onPick(code)}
                >
                  <span>
                    {info.label}
                    <DirectionMark direction={info.direction} />
                    {info.model && <ModelBadge />}
                    {info.outcome && <OutcomeBadge />}
                  </span>
                  {taken && <span className={styles.taken}>{takenLabel}</span>}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </>
  )
}
