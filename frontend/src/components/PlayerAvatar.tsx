import { useState } from 'react'

import { initials } from '../lib/initials'
import styles from './PlayerAvatar.module.css'

/** The player's PitchAPI photo (terms confirmed by the user, 2026-11-28), loaded by the
 * browser straight from PitchAPI's CDN. Initials when there's no photo or it fails to load. */
export function PlayerAvatar({
  name,
  imageUrl,
  size = 56,
}: {
  name: string
  imageUrl: string | null
  size?: number
}) {
  const [failed, setFailed] = useState(false)
  const box = { width: size, height: size, fontSize: Math.round(size * 0.36) }
  if (imageUrl && !failed) {
    return (
      <img
        className={styles.photo}
        style={box}
        src={imageUrl}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    )
  }
  return (
    <div className={styles.initials} style={box} aria-hidden="true">
      {initials(name)}
    </div>
  )
}
