// Fixed lists and limits for everything people can log.
// The limits here mirror the CHECK constraints in supabase/migrations.

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const
export type MealType = (typeof MEAL_TYPES)[number]
export const MAIN_MEALS = ['breakfast', 'lunch', 'dinner'] as const
export const MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
}

export const MOODS = [
  { value: 1, label: 'Rough', emoji: '😞' },
  { value: 2, label: 'Low', emoji: '😕' },
  { value: 3, label: 'Okay', emoji: '😐' },
  { value: 4, label: 'Good', emoji: '🙂' },
  { value: 5, label: 'Great', emoji: '😄' },
] as const

export const MOOD_TAGS = ['happy', 'calm', 'energetic', 'focused', 'tired', 'anxious', 'stressed', 'irritable'] as const

export const FLOWS = ['light', 'medium', 'heavy'] as const
export type Flow = (typeof FLOWS)[number]

export const PERIOD_SYMPTOMS = [
  'cramps',
  'headache',
  'bloating',
  'fatigue',
  'mood swings',
  'backache',
  'nausea',
  'tender breasts',
] as const

export const WATER_QUICK_ML = [250, 500] as const
export const MAX_BACKFILL_DAYS = 90

export type WellnessGroup = 'Sleep and activity' | 'Body' | 'Habits' | 'Vitals'
export type WellnessKind = 'number' | 'scale' | 'toggle'

export interface WellnessMetric {
  key: string
  label: string
  group: WellnessGroup
  kind: WellnessKind
  unit?: string
  min: number
  max: number
  step?: number
  integer?: boolean
}

export const WELLNESS: readonly WellnessMetric[] = [
  { key: 'sleep_hours', label: 'Sleep', group: 'Sleep and activity', kind: 'number', unit: 'hours', min: 0, max: 24, step: 0.5 },
  { key: 'workout_minutes', label: 'Workout', group: 'Sleep and activity', kind: 'number', unit: 'min', min: 0, max: 1440, integer: true },
  { key: 'energy', label: 'Energy', group: 'Sleep and activity', kind: 'scale', min: 1, max: 5 },
  { key: 'stress', label: 'Stress', group: 'Sleep and activity', kind: 'scale', min: 1, max: 5 },
  { key: 'pain', label: 'Aches and pain', group: 'Sleep and activity', kind: 'scale', min: 1, max: 5 },
  { key: 'waist_cm', label: 'Waist', group: 'Body', kind: 'number', unit: 'cm', min: 20, max: 250, step: 0.5 },
  { key: 'hip_cm', label: 'Hips', group: 'Body', kind: 'number', unit: 'cm', min: 20, max: 250, step: 0.5 },
  { key: 'chest_cm', label: 'Chest', group: 'Body', kind: 'number', unit: 'cm', min: 20, max: 250, step: 0.5 },
  { key: 'caffeine_cups', label: 'Tea or coffee', group: 'Habits', kind: 'number', unit: 'cups', min: 0, max: 30, integer: true },
  { key: 'alcohol_units', label: 'Alcohol', group: 'Habits', kind: 'number', unit: 'drinks', min: 0, max: 50, integer: true },
  { key: 'screen_hours', label: 'Screen time', group: 'Habits', kind: 'number', unit: 'hours', min: 0, max: 24, step: 0.5 },
  { key: 'supplements_taken', label: 'Took my medicines or supplements', group: 'Habits', kind: 'toggle', min: 0, max: 1 },
  { key: 'heart_rate', label: 'Resting heart rate', group: 'Vitals', kind: 'number', unit: 'bpm', min: 20, max: 250, integer: true },
  { key: 'bp_systolic', label: 'Blood pressure, upper', group: 'Vitals', kind: 'number', unit: 'mmHg', min: 50, max: 260, integer: true },
  { key: 'bp_diastolic', label: 'Blood pressure, lower', group: 'Vitals', kind: 'number', unit: 'mmHg', min: 30, max: 160, integer: true },
]

export const WELLNESS_GROUPS: readonly WellnessGroup[] = ['Sleep and activity', 'Body', 'Habits', 'Vitals']
export const WELLNESS_BY_KEY: Record<string, WellnessMetric> = Object.fromEntries(WELLNESS.map((m) => [m.key, m]))

/** "Sleep 7 hours", "Energy 4/5", or just the label for a yes/no item. */
export function describeWellness(m: WellnessMetric, value: number): string {
  if (m.kind === 'toggle') return m.label
  if (m.kind === 'scale') return `${m.label} ${value}/5`
  return `${m.label} ${value}${m.unit ? ` ${m.unit}` : ''}`
}
