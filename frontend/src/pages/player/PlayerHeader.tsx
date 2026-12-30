import type { ReactNode } from 'react'

import type { Schemas } from '../../api/client'
import { PlayerAvatar } from '../../components/PlayerAvatar'
import styles from './Player.module.css'
import { plural } from '../../lib/plural'

type Player = Schemas['PlayerOut']

const ROLE_SOURCE = {
  starts: 'from his starts',
  listed: 'from his listed position (no starts)',
} as const

/** `children`: actions at the right of the header (the profile's Compare link). */
export function PlayerHeader({ player, children }: { player: Player; children?: ReactNode }) {
  const teams = player.teams.map((t) => t.name).join(' → ') || 'No team'
  return (
    <header className={styles.header}>
      <PlayerAvatar name={player.name} imageUrl={player.image_url} />
      <div>
        <h1 className={styles.name}>{player.name}</h1>
        <p className={styles.sub}>
          {teams}
          {player.country_code && <> · {player.country_code}</>} · {player.provenance.competition}{' '}
          {player.provenance.season}
        </p>
      </div>
      {children && <div className={styles.headerActions}>{children}</div>}
    </header>
  )
}

export function PlayerFacts({ player }: { player: Player }) {
  const rating = player.rating
  return (
    <section className={styles.card} aria-label="Season summary">
      <dl className={styles.facts}>
        <Fact label="Minutes" value={player.minutes.toLocaleString('en-GB')} />
        <Fact label="Matches" value={`${player.matches} (${player.starts} starts)`} />
        <Fact
          label="Average rating"
          value={rating.average === null ? '—' : rating.average.toFixed(2)}
          note={plural(rating.rated_matches, 'rated match', 'rated matches')}
        />
        <Fact
          label="Position"
          value={player.primary_role ?? 'None'}
          note={
            player.role_source ? ROLE_SOURCE[player.role_source] : 'no starts or listed position'
          }
        />
        <div>
          <dt>Peer group</dt>
          <dd>
            {player.group ? (
              <>
                {player.group.role} · {player.group.size} players
                <span className={styles.note}>
                  ≥ {player.group.min_minutes} min
                  {player.group.small_sample && ' · ⚠ small sample'}
                </span>
              </>
            ) : (
              <span className={styles.muted}>Not ranked</span>
            )}
          </dd>
        </div>
      </dl>
      {player.starts_by_role.length > 0 && (
        <p className={styles.roles}>
          As a starter:{' '}
          {player.starts_by_role.map((r, i) => (
            <span key={r.role}>
              {i > 0 && ', '}
              <strong>{r.role}</strong> {r.starts} {r.starts === 1 ? 'start' : 'starts'} (
              {r.minutes} min)
            </span>
          ))}
        </p>
      )}
      {player.teams.length > 1 && (
        <p className={styles.roles}>
          Teams:{' '}
          {player.teams.map((t, i) => (
            <span key={t.name}>
              {i > 0 && ', '}
              {t.name} {t.minutes} min in {t.matches}
            </span>
          ))}
        </p>
      )}
    </section>
  )
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value}
        {note && <span className={styles.note}>{note}</span>}
      </dd>
    </div>
  )
}
