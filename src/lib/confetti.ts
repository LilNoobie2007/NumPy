import confetti from 'canvas-confetti'

const COLORS = ['#F2385A', '#F5A524', '#1FA2C9', '#7B5CE6', '#FFFFFF']

// Heart outline from the canvas-confetti shape docs.
const heart = confetti.shapeFromPath({
  path: 'M167 72c19,-38 37,-56 75,-56 42,0 76,33 76,75 0,76 -76,151 -151,227 -76,-76 -151,-151 -151,-227 0,-42 33,-75 75,-75 38,0 57,18 76,56z',
})

/** Burst of hearts and dots. Skipped when the person prefers reduced motion. */
export function heartBurst(origin: { x: number; y: number } = { x: 0.5, y: 0.55 }) {
  if (typeof window === 'undefined') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  void confetti({
    particleCount: 80,
    spread: 90,
    startVelocity: 42,
    gravity: 0.9,
    scalar: 1.6,
    ticks: 220,
    origin,
    colors: COLORS,
    shapes: [heart, 'circle'],
    disableForReducedMotion: true,
  })
}
