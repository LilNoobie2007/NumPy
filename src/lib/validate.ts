export type NumberResult = { ok: true; value: number } | { ok: false; error: string }

interface NumberRules {
  /** what to ask for in the "Enter ..." message, for example "your weight in kg" */
  what: string
  min: number
  max: number
  integer?: boolean
}

const fmt = (n: number) => n.toLocaleString('en-IN')

/** Parses what someone typed. Accepts "65,5" as well as "65.5". UX only: the database checks the same limits. */
export function parseNumber(raw: string, rules: NumberRules): NumberResult {
  const text = raw.trim().replace(',', '.')
  if (text === '') return { ok: false, error: `Enter ${rules.what}` }
  if (!/^\d+(\.\d+)?$/.test(text)) return { ok: false, error: 'Use numbers only' }
  const value = Number(text)
  if (!Number.isFinite(value)) return { ok: false, error: 'Use numbers only' }
  if (rules.integer && !Number.isInteger(value)) return { ok: false, error: 'Use a whole number' }
  if (value < rules.min || value > rules.max) {
    return { ok: false, error: `Use a number between ${fmt(rules.min)} and ${fmt(rules.max)}` }
  }
  return { ok: true, value }
}
