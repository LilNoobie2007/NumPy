// On-device statistical correlation engine (runs inside correlation.worker.ts).
// Zero external APIs; strictly enforces sample-size (n >= 14) and strength (|r| >= 0.35) guardrails.

export interface DailyVector {
  date: string
  water_ml: number | null
  steps: number | null
  mood: number | null
  sleep_hours: number | null
  workout_minutes: number | null
  energy: number | null
  stress: number | null
  caffeine_cups: number | null
}

export interface CorrelationInput {
  rows: DailyVector[]
  goals: { water?: number; steps?: number }
}

export interface PatternInsight {
  id: string
  icon: string
  title: string
  detail: string
  strength: 'Strong pattern' | 'Early trend'
  samples: number
  score: number
}

export interface CorrelationOutput {
  insights: PatternInsight[]
  daysLogged: number
  minSamples: number
}

const MIN_SAMPLES = 14
const MIN_R = 0.35

function pearson(xs: readonly number[], ys: readonly number[]): number {
  const n = xs.length
  if (n < MIN_SAMPLES) return 0
  let sumX = 0
  let sumY = 0
  for (let i = 0; i < n; i++) {
    sumX += xs[i]
    sumY += ys[i]
  }
  const meanX = sumX / n
  const meanY = sumY / n
  let num = 0
  let denX = 0
  let denY = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX
    const dy = ys[i] - meanY
    num += dx * dy
    denX += dx * dx
    denY += dy * dy
  }
  const den = Math.sqrt(denX * denY)
  return den === 0 ? 0 : num / den
}

function avg(nums: readonly number[]): number {
  return nums.length === 0 ? 0 : nums.reduce((a, b) => a + b, 0) / nums.length
}

function median(nums: readonly number[]): number {
  if (nums.length === 0) return 0
  const s = [...nums].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid]
}

function nextDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + 1))
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
}

type MetricKey = Exclude<keyof DailyVector, 'date'>

interface PairRule {
  id: string
  icon: string
  xKey: MetricKey
  yKey: MetricKey
  /** 0 = same day, 1 = previous day's x vs today's y */
  lagDays: 0 | 1
  threshold?: (goals: CorrelationInput['goals'], xs: number[]) => number
  describe: (r: number, highAvg: number, lowAvg: number, threshold: number) => { title: string; detail: string } | null
}

const RULES: PairRule[] = [
  {
    id: 'water-mood',
    icon: '💧',
    xKey: 'water_ml',
    yKey: 'mood',
    lagDays: 0,
    threshold: (g, xs) => g.water ?? median(xs),
    describe: (r, hi, lo) => {
      if (r <= 0 || hi - lo < 0.25) return null
      return {
        title: 'Hydration lifts your mood',
        detail: `On hydrated days your mood averages ${hi.toFixed(1)}/5 vs ${lo.toFixed(1)}/5 on lighter days.`,
      }
    },
  },
  {
    id: 'sleep-mood',
    icon: '🌙',
    xKey: 'sleep_hours',
    yKey: 'mood',
    lagDays: 0,
    threshold: () => 7,
    describe: (r, hi, lo) => {
      if (r <= 0 || hi - lo < 0.25) return null
      return {
        title: '7h+ sleep brightens your day',
        detail: `After 7h+ sleep, mood averages ${hi.toFixed(1)}/5 compared to ${lo.toFixed(1)}/5 on shorter nights.`,
      }
    },
  },
  {
    id: 'sleep-steps',
    icon: '👟',
    xKey: 'sleep_hours',
    yKey: 'steps',
    lagDays: 0,
    threshold: () => 7,
    describe: (r, hi, lo) => {
      if (r <= 0 || lo <= 0) return null
      const pct = Math.round(((hi - lo) / lo) * 100)
      if (pct < 12) return null
      return {
        title: 'Better sleep fuels more steps',
        detail: `On days with 7h+ sleep, you walk about ${pct}% more (~${Math.round(hi).toLocaleString('en-IN')} steps).`,
      }
    },
  },
  {
    id: 'steps-mood',
    icon: '✨',
    xKey: 'steps',
    yKey: 'mood',
    lagDays: 0,
    threshold: (g, xs) => g.steps ?? median(xs),
    describe: (r, hi, lo) => {
      if (r <= 0 || hi - lo < 0.25) return null
      return {
        title: 'Active days match better moods',
        detail: `Hitting your walk target pairs with a ${hi.toFixed(1)}/5 mood vs ${lo.toFixed(1)}/5 on quieter days.`,
      }
    },
  },
  {
    id: 'water-energy',
    icon: '⚡',
    xKey: 'water_ml',
    yKey: 'energy',
    lagDays: 0,
    threshold: (g, xs) => g.water ?? median(xs),
    describe: (r, hi, lo) => {
      if (r <= 0 || hi - lo < 0.3) return null
      return {
        title: 'Water keeps energy steady',
        detail: `Energy averages ${hi.toFixed(1)}/5 on goal-met hydration days vs ${lo.toFixed(1)}/5 otherwise.`,
      }
    },
  },
  {
    id: 'steps-next-sleep',
    icon: '🛌',
    xKey: 'steps',
    yKey: 'sleep_hours',
    lagDays: 1,
    threshold: (g, xs) => g.steps ?? median(xs),
    describe: (r, hi, lo) => {
      if (r <= 0 || hi - lo < 0.35) return null
      return {
        title: 'Walking helps you sleep longer',
        detail: `Active days are followed by ~${hi.toFixed(1)}h sleep vs ${lo.toFixed(1)}h after low-step days.`,
      }
    },
  },
  {
    id: 'caffeine-sleep',
    icon: '☕',
    xKey: 'caffeine_cups',
    yKey: 'sleep_hours',
    lagDays: 0,
    threshold: () => 2,
    describe: (r, hi, lo) => {
      if (r >= 0 || lo - hi < 0.35) return null
      return {
        title: 'Extra caffeine trims sleep',
        detail: `Days with 2+ cups average ${hi.toFixed(1)}h sleep vs ${lo.toFixed(1)}h on lighter caffeine days.`,
      }
    },
  },
  {
    id: 'water-steps',
    icon: '🌊',
    xKey: 'water_ml',
    yKey: 'steps',
    lagDays: 0,
    threshold: (g, xs) => g.water ?? median(xs),
    describe: (r, hi, lo) => {
      if (r <= 0 || lo <= 0) return null
      const pct = Math.round(((hi - lo) / lo) * 100)
      if (pct < 15) return null
      return {
        title: 'Hydration & movement move together',
        detail: `On days you hit your water goal, you average ${Math.round(hi).toLocaleString('en-IN')} steps (+${pct}%).`,
      }
    },
  },
]

export function computeCorrelations(input: CorrelationInput): CorrelationOutput {
  const byDate = new Map(input.rows.map((r) => [r.date, r]))
  const daysLogged = input.rows.filter((r) => (r.water_ml ?? 0) > 0 || r.steps !== null || r.mood !== null).length
  const found: PatternInsight[] = []

  for (const rule of RULES) {
    const xs: number[] = []
    const ys: number[] = []

    for (const row of input.rows) {
      const target = rule.lagDays === 1 ? byDate.get(nextDate(row.date)) : row
      if (!target) continue
      const xv = row[rule.xKey]
      const yv = target[rule.yKey]
      if (xv === null || yv === null) continue
      if (rule.xKey === 'water_ml' && xv <= 0) continue
      xs.push(xv)
      ys.push(yv)
    }

    if (xs.length < MIN_SAMPLES) continue
    const r = pearson(xs, ys)
    if (Math.abs(r) < MIN_R) continue

    const cut = rule.threshold ? rule.threshold(input.goals, xs) : median(xs)
    const highY: number[] = []
    const lowY: number[] = []
    for (let i = 0; i < xs.length; i++) {
      if (xs[i] >= cut) highY.push(ys[i])
      else lowY.push(ys[i])
    }
    if (highY.length < 4 || lowY.length < 4) continue

    const copy = rule.describe(r, avg(highY), avg(lowY), cut)
    if (!copy) continue

    found.push({
      id: rule.id,
      icon: rule.icon,
      title: copy.title,
      detail: copy.detail,
      strength: Math.abs(r) >= 0.55 && xs.length >= 21 ? 'Strong pattern' : 'Early trend',
      samples: xs.length,
      score: Math.abs(r) * Math.log2(xs.length),
    })
  }

  found.sort((a, b) => b.score - a.score)

  return {
    insights: found.slice(0, 2),
    daysLogged,
    minSamples: MIN_SAMPLES,
  }
}