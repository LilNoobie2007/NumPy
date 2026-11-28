import { z } from 'zod'
import { ageFromDob, bmi } from '@/lib/goals'
import { cleanText } from '@/lib/sanitize'

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(254, 'That email is too long')

export const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code from your email')

export const nameSchema = z
  .string()
  .transform((s) => cleanText(s, 40))
  .pipe(
    z
      .string()
      .min(1, 'Tell us what to call you')
      .max(40, 'Keep it to 40 characters or fewer')
      .regex(/^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u, 'Use letters, spaces, apostrophes or hyphens'),
  )

const num = (what: string) =>
  z.number({ required_error: `Enter ${what}`, invalid_type_error: `Enter ${what}` })

// Onboarding is validated one step at a time, then once more as a whole.
const step1 = { name: nameSchema }

const step2 = {
  dob: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick your date of birth')
    .refine((d) => ageFromDob(d) >= 18, 'NumPy is for adults, 18 and over')
    .refine((d) => ageFromDob(d) <= 110, 'Check the year'),
  heightCm: num('your height in cm').min(100, 'Height must be at least 100 cm').max(230, 'Height must be 230 cm or less'),
  weightKg: num('your weight in kg').min(30, 'Weight must be at least 30 kg').max(300, 'Weight must be 300 kg or less'),
  targetWeightKg: num('a target weight in kg')
    .min(30, 'Target must be at least 30 kg')
    .max(300, 'Target must be 300 kg or less'),
}

const step3 = {
  waterMl: num('a water goal in ml').int('Use a whole number').min(500, 'At least 500 ml').max(6000, 'At most 6,000 ml'),
  steps: num('a steps goal').int('Use a whole number').min(1000, 'At least 1,000 steps').max(40000, 'At most 40,000 steps'),
}

const step4 = {
  tone: z.enum(['roast', 'gentle']),
  tracksPeriods: z.boolean(),
}

const bmiRule = (v: { targetWeightKg: number; heightCm: number }) => bmi(v.targetWeightKg, v.heightCm) >= 18.5
const bmiIssue = {
  path: ['targetWeightKg'],
  message: 'Pick a target at a healthy BMI (18.5 or above). For anything lower, talk to a doctor first.',
}

export const stepSchemas = [
  z.object(step1),
  z.object(step2).refine(bmiRule, bmiIssue),
  z.object(step3),
  z.object(step4),
] as const

export const onboardingSchema = z.object({ ...step1, ...step2, ...step3, ...step4 }).refine(bmiRule, bmiIssue)

export type OnboardingValues = z.infer<typeof onboardingSchema>

// Settings reuses the same field rules as onboarding. Height isn't editable, so the BMI rule gets it passed in.
export const settingsSchema = (heightCm: number) =>
  z
    .object({
      name: step1.name,
      targetWeightKg: step2.targetWeightKg,
      waterMl: step3.waterMl,
      steps: step3.steps,
      tone: step4.tone,
      tracksPeriods: step4.tracksPeriods,
      periodPredictions: z.boolean(),
    })
    .refine((v) => bmi(v.targetWeightKg, heightCm) >= 18.5, bmiIssue)

export type SettingsValues = z.infer<ReturnType<typeof settingsSchema>>
