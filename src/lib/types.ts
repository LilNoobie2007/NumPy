export interface Profile {
  id: string
  name: string
  dob: string
  height_cm: number
  timezone: string
  tone: 'roast' | 'gentle'
  tracks_periods: boolean
  period_predictions: boolean
  adaptive_cycle_goals?: boolean
  quiet_start: string
  quiet_end: string
  onboarding_done: boolean
  created_at: string
}