// Smart goal suggestions. These only ever fill placeholders or a "Use suggestion"
// button. The person always decides the final number.

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const roundTo = (n: number, step: number) => Math.round(n / step) * step

export function ageFromDob(dob: string, now: Date = new Date()): number {
  const [y, m, d] = dob.split('-').map(Number)
  if (!y || !m || !d) return NaN
  let age = now.getFullYear() - y
  const monthNow = now.getMonth() + 1
  const hadBirthday = monthNow > m || (monthNow === m && now.getDate() >= d)
  if (!hadBirthday) age -= 1
  return age
}

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100
  return weightKg / (m * m)
}

/** About 35 ml per kg, rounded to a glass-friendly 250 ml, kept between 1.5 and 4 litres. */
export function suggestWaterMl(weightKg: number): number {
  return clamp(roundTo(weightKg * 35, 250), 1500, 4000)
}

export function suggestSteps(age: number): number {
  return Number.isFinite(age) && age >= 60 ? 6000 : 8000
}

/**
 * Stay put if the current weight is already in the usual healthy BMI range
 * (18.5 to 24.9); otherwise suggest the weight at BMI 22.
 */
export function suggestTargetWeightKg(heightCm: number, weightKg: number): number {
  const m = heightCm / 100
  const lo = 18.5 * m * m
  const hi = 24.9 * m * m
  if (weightKg >= lo && weightKg <= hi) return roundTo(weightKg, 0.5)
  return roundTo(22 * m * m, 0.5)
}

export const isPositive = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n > 0
