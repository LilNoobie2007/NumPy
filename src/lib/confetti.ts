import confetti from 'canvas-confetti'

const COLORS = ['#F2385A', '#F5A524', '#1FA2C9', '#7B5CE6', '#FFFFFF']

const heart = confetti.shapeFromPath({
  path: 'M167 72c19,-38 37,-56 75,-56 42,0 76,33 76,75 0,76 -76,151 -151,227 -76,-76 -151,-151 -151,-227 0,-42 33,-75 75,-75 38,0 57,18 76,56z',
})

function reducedMotion(): boolean {
  return typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Burst of hearts and dots when a single ring closes. */
export function heartBurst(origin: { x: number; y: number } = { x: 0.5, y: 0.55 }) {
  if (reducedMotion()) return
  void confetti({
    particleCount: 72,
    spread: 86,
    startVelocity: 40,
    gravity: 0.9,
    scalar: 1.5,
    ticks: 210,
    origin,
    colors: COLORS,
    shapes: [heart, 'circle'],
    disableForReducedMotion: true,
  })
}

/** Subtle micro-burst for quick wins (habits, rest shield, magic save). */
export function sparklePop(origin: { x: number; y: number } = { x: 0.5, y: 0.6 }) {
  if (reducedMotion()) return
  void confetti({
    particleCount: 28,
    spread: 60,
    startVelocity: 28,
    gravity: 1.05,
    scalar: 1.05,
    ticks: 140,
    origin,
    colors: COLORS,
    shapes: ['circle'],
    disableForReducedMotion: true,
  })
}

/** Dual side-cannon party popper + center heart shower when all 3 rings close. */
export function partyPopper() {
  if (reducedMotion()) return
  const base = {
    particleCount: 48,
    spread: 62,
    startVelocity: 48,
    gravity: 0.88,
    scalar: 1.25,
    ticks: 240,
    colors: COLORS,
    shapes: [heart, 'circle'] as confetti.Shape[],
    disableForReducedMotion: true,
  }
  void confetti({ ...base, angle: 60, origin: { x: 0.06, y: 0.72 } })
  void confetti({ ...base, angle: 120, origin: { x: 0.94, y: 0.72 } })
  window.setTimeout(() => {
    heartBurst({ x: 0.5, y: 0.48 })
  }, 180)
}