import styles from './Backdrop.module.css'

/** Pitch dimensions in decimetres (105 × 68 m), so the markings below are to scale. */
const W = 1050
const H = 680
const MID = W / 2
const BOX = { depth: 165, width: 403.2 } // penalty area: 16.5 m × 40.32 m
const SIX = { depth: 55, width: 183.2 } // goal area: 5.5 m × 18.32 m
const SPOT = 110 // penalty spot: 11 m from the goal line
const CIRCLE = 91.5 // centre circle and penalty arc radius: 9.15 m

/** The penalty arc: the part of the 9.15 m circle round the spot that lies outside the box. */
function arc(spotX: number, side: 1 | -1): string {
  const dx = BOX.depth - SPOT
  const dy = Math.sqrt(CIRCLE ** 2 - dx ** 2)
  const x = spotX + side * dx
  return `M ${x} ${H / 2 - dy} A ${CIRCLE} ${CIRCLE} 0 0 ${side === 1 ? 1 : 0} ${x} ${H / 2 + dy}`
}

/** One end's penalty area, goal area, arc and spot. */
function End({ side }: { side: 1 | -1 }) {
  const goal = side === 1 ? 0 : W
  const box = side === 1 ? 0 : W - BOX.depth
  const six = side === 1 ? 0 : W - SIX.depth
  const spot = goal + side * SPOT
  return (
    <>
      <rect x={box} y={(H - BOX.width) / 2} width={BOX.depth} height={BOX.width} pathLength={1} />
      <rect x={six} y={(H - SIX.width) / 2} width={SIX.depth} height={SIX.width} pathLength={1} />
      <path d={arc(spot, side)} pathLength={1} />
      <circle className={styles.spot} cx={spot} cy={H / 2} r={4} />
    </>
  )
}

/** The home page's background: two slow colour glows, fixed to the viewport behind the content
 * (the top bar and side menu are opaque, so they show only in the main area). Decorative:
 * hidden from assistive tech. Colours come from the --home-bg-* tokens, which follow the
 * theme's accent unless a theme sets them. */
export function Backdrop() {
  return (
    <div className={styles.backdrop} aria-hidden="true">
      <div className={`${styles.glow} ${styles.glowA}`} />
      <div className={`${styles.glow} ${styles.glowB}`} />
    </div>
  )
}

/** Pitch markings drawn in once, placed by the page (the hero) rather than the viewport, so
 * they sit in the same spot relative to the text at every window width. Decorative. */
export function Pitch({ className }: { className?: string }) {
  return (
    <div className={`${styles.pitchBox} ${className ?? ''}`} aria-hidden="true">
      <svg className={styles.pitch} viewBox={`-10 -10 ${W + 20} ${H + 20}`} fill="none">
        <rect x={0} y={0} width={W} height={H} pathLength={1} />
        <line x1={MID} y1={0} x2={MID} y2={H} pathLength={1} />
        <circle cx={MID} cy={H / 2} r={CIRCLE} pathLength={1} />
        <circle className={styles.spot} cx={MID} cy={H / 2} r={4} />
        <End side={1} />
        <End side={-1} />
      </svg>
    </div>
  )
}
