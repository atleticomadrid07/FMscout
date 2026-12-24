import type { CSSProperties } from 'react'
import { Link } from 'react-router'

import { useScope, withScope } from '../state/scope'
import { readSnapshot } from '../viewmodels/homeSpotlight'
import styles from './Home.module.css'
import { Backdrop, Pitch } from './home/Backdrop'
import { CountUp } from './home/CountUp'
import { Spotlight } from './home/Spotlight'
import spotlightFile from './home/spotlight.json'

/** Read once: the snapshot ships with the page, so the home page makes no API requests. */
const SNAPSHOT = readSnapshot(spotlightFile)

/** The card's place in the entrance stagger (read by Home.module.css as --i). */
const stagger = (i: number) => ({ '--i': i }) as CSSProperties

/** What the app offers right now. Only features that exist: more cards as they ship. */
export function HomePage() {
  const { key } = useScope()
  return (
    <div className={styles.home}>
      <Backdrop />
      <section className={styles.hero}>
        <Pitch className={styles.pitch} />
        <div className={styles.intro}>
          <h1>Scout</h1>
          <p className={styles.lede}>
            Look up players, read their season in full, and see how they compare with others in
            their position.
          </p>
          {SNAPSHOT && (
            <dl className={styles.glance}>
              <div>
                <dt>matches</dt>
                <dd>
                  <CountUp value={SNAPSHOT.season.matches} />
                </dd>
              </div>
              <div>
                <dt>players ranked</dt>
                <dd>
                  <CountUp value={SNAPSHOT.season.ranked_players} />
                </dd>
              </div>
              <div>
                <dt>position groups</dt>
                <dd>
                  <CountUp value={SNAPSHOT.season.positions} />
                </dd>
              </div>
            </dl>
          )}
        </div>
        {SNAPSHOT && SNAPSHOT.players.length > 0 && <Spotlight snapshot={SNAPSHOT} />}
      </section>

      <div className={styles.grid}>
        <Link to={withScope('/players', key)} className={styles.card} style={stagger(0)}>
          <h2>Find players</h2>
          <p>
            Search by name from the top bar: accents and initials are fine (“odegard”, “E.
            Haaland”). Filter by position, team and minutes played.
          </p>
          <span className={styles.cta}>
            Search players <span aria-hidden="true">→</span>
          </span>
        </Link>
        <Link to={withScope('/groups', key)} className={styles.card} style={stagger(1)}>
          <h2>Position groups</h2>
          <p>
            Rank a whole position on the stats you choose, and plot any two of them against each
            other to see who stands out.
          </p>
          <span className={styles.cta}>
            Browse groups <span aria-hidden="true">→</span>
          </span>
        </Link>
        <div className={styles.card} style={stagger(2)}>
          <h2>Player profiles</h2>
          <p>
            A season summary, every stat per 90 or as totals, and a percentile against his position
            group, which you can tighten or loosen by minutes played.
          </p>
          <span className={styles.hint}>Open any player from the search or the spotlight.</span>
        </div>
      </div>
    </div>
  )
}
