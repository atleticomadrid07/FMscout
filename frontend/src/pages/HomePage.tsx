import { Link } from 'react-router'

import { useScope, withScope } from '../state/scope'
import styles from './Home.module.css'

/** What the app offers right now. Only features that exist: more cards as they ship. */
export function HomePage() {
  const { key } = useScope()
  return (
    <div className={styles.home}>
      <section className={styles.hero}>
        <h1>Scout</h1>
        <p>
          Look up players, read their season in full, and see how they compare with others in their
          position.
        </p>
      </section>
      <div className={styles.grid}>
        <Link to={withScope('/players', key)} className={styles.card}>
          <h2>Find players</h2>
          <p>
            Search by name from the top bar: accents and initials are fine (“odegard”, “E.
            Haaland”). Filter by position, team and minutes played.
          </p>
          <span className={styles.cta}>Search players →</span>
        </Link>
        <div className={styles.card}>
          <h2>Player profiles</h2>
          <p>
            A season summary, every stat per 90 or as totals, and a percentile against his position
            group, which you can tighten or loosen by minutes played.
          </p>
          <span className={styles.hint}>Open any player from the search.</span>
        </div>
      </div>
    </div>
  )
}
