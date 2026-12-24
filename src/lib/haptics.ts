function canVibrate(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  if (typeof navigator.vibrate !== 'function') return false
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  return true
}

/** Crisp micro-tap for quick logs (water glass, toggle, chip). */
export function hapticTap() {
  if (canVibrate()) navigator.vibrate(10)
}

/** Double pulse when a single goal ring closes. */
export function hapticSuccess() {
  if (canVibrate()) navigator.vibrate([12, 40, 18])
}

/** Celebratory triple pulse for all 3 rings full. */
export function hapticCelebrate() {
  if (canVibrate()) navigator.vibrate([16, 45, 22, 45, 36])
}

/** Distinct double-buzz for errors, blocked permissions, or cooldowns. */
export function hapticError() {
  if (canVibrate()) navigator.vibrate([28, 50, 28])
}