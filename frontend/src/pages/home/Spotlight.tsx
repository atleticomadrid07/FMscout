import { useState } from 'react'
import { Link } from 'react-router'

import { PlayerAvatar } from '../../components/PlayerAvatar'
import { useReducedMotion } from '../../lib/useReducedMotion'
import { withScope } from '../../state/scope'
import { type Snapshot, snapshotDate, statView, stepIndex } from '../../viewmodels/homeSpotlight'
import styles from './Spotlight.module.css'

/** Long enough to read three stats; WCAG 2.2.2 asks for a pause control past 5 s (below). */
export const ROTATE_MS = 7000

/** Curated players on a rotation, from the snapshot (no requests). It pauses on hover and on
 * keyboard focus, has a pause button, and never autoplays when the system asks for less
 * motion. While it rotates the slide isn't announced (aria-live off) so a screen reader isn't
 * interrupted every few seconds; paused, changes are announced. */
export function Spotlight({ snapshot }: { snapshot: Snapshot }) {
  const reduced = useReducedMotion()
  const [index, setIndex] = useState(0)
  const [stopped, setStopped] = useState(false) // the user's pause button
  const [held, setHeld] = useState(false) // hover or focus inside
  const count = snapshot.players.length
  // The active dot's progress bar is the timer: its animation ending moves on, so pausing it
  // (hover, focus, the button) stops the rotation exactly where the bar stands. A separate
  // setTimeout would restart from zero after a hover while the bar resumed halfway.
  const rotating = count > 1 && !reduced && !stopped && !held

  const player = snapshot.players[index]
  if (!player) return null
  const { provenance, generated_at } = snapshot
  const go = (step: 1 | -1) => setIndex((i) => stepIndex(i, count, step))

  return (
    <section
      className={styles.spotlight}
      aria-roledescription="carousel"
      aria-label="Player spotlight"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false)
      }}
    >
      <header className={styles.head}>
        <h2>Spotlight</h2>
        {count > 1 && (
          <div className={styles.controls}>
            <button
              type="button"
              className={styles.arrow}
              onClick={() => go(-1)}
              aria-label="Previous player"
            >
              ‹
            </button>
            {!reduced && (
              <button
                type="button"
                className={styles.pause}
                onClick={() => setStopped(!stopped)}
                aria-pressed={stopped}
              >
                {stopped ? 'Play' : 'Pause'}
              </button>
            )}
            <button
              type="button"
              className={styles.arrow}
              onClick={() => go(1)}
              aria-label="Next player"
            >
              ›
            </button>
          </div>
        )}
      </header>

      <div aria-live={rotating ? 'off' : 'polite'}>
        <article
          key={player.id}
          className={styles.slide}
          aria-roledescription="slide"
          aria-label={`${index + 1} of ${count}: ${player.name}`}
        >
          <div className={styles.who}>
            <PlayerAvatar name={player.name} imageUrl={player.image_url} size={72} />
            <div>
              <h3 className={styles.name}>{player.name}</h3>
              <p className={styles.meta}>
                {player.position.label}
                {player.team && ` · ${player.team}`}
              </p>
              <p className={styles.meta}>
                {player.minutes.toLocaleString('en-GB')} min · {player.matches} matches
              </p>
            </div>
          </div>
          <ul className={styles.stats}>
            {player.stats.map((stat, i) => {
              const view = statView(stat)
              return (
                <li key={stat.metric} className={styles.stat}>
                  <span className={styles.statLabel}>{view.label}</span>
                  <span className={styles.statValue}>
                    {view.value}
                    {view.unit && <small> {view.unit}</small>}
                  </span>
                  <span className={styles.track} aria-hidden="true">
                    <span
                      className={styles.fill}
                      style={{
                        width: `${Math.max(view.pct, 1.5)}%`,
                        animationDelay: `${i * 90}ms`,
                      }}
                    />
                  </span>
                  <span className={styles.rank}>{view.rank}</span>
                </li>
              )
            })}
          </ul>
          <p className={styles.note}>
            Percentiles among {player.group.size} {player.group.role}s with at least{' '}
            {player.group.min_minutes} minutes.
          </p>
          <Link to={withScope(`/players/${player.id}`, provenance.scope)} className={styles.open}>
            Open full profile <span aria-hidden="true">→</span>
          </Link>
        </article>
      </div>

      {count > 1 && (
        <div className={styles.dots}>
          {snapshot.players.map((p, i) => (
            <button
              key={p.id}
              type="button"
              className={styles.dot}
              aria-label={`Show ${p.name}`}
              aria-current={i === index ? 'true' : undefined}
              onClick={() => setIndex(i)}
            >
              {i === index && !reduced && (
                <span
                  key={`${p.id}-${index}`}
                  className={styles.progress}
                  style={{
                    animationDuration: `${ROTATE_MS}ms`,
                    animationPlayState: rotating ? 'running' : 'paused',
                  }}
                  onAnimationEnd={() => go(1)}
                />
              )}
            </button>
          ))}
        </div>
      )}

      <p className={styles.source}>
        {provenance.competition} {provenance.season} · source: PitchAPI · snapshot{' '}
        {snapshotDate(generated_at)}
      </p>
    </section>
  )
}
