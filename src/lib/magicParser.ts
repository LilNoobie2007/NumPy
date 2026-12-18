// Pure-TypeScript on-device Hinglish & English health log parser (runs inside magicParser.worker.ts).
// Zero external APIs, zero model downloads, ~6 KB gzipped.

export type MagicMealType = 'breakfast' | 'lunch' | 'dinner'

export type ParsedItem =
  | { id: string; kind: 'water'; ml: number; label: string }
  | { id: string; kind: 'steps'; steps: number; label: string }
  | { id: string; kind: 'weight'; kg: number; label: string }
  | { id: string; kind: 'workout_minutes'; minutes: number; label: string }
  | { id: string; kind: 'sleep_hours'; hours: number; label: string }
  | { id: string; kind: 'caffeine_cups'; cups: number; label: string }
  | { id: string; kind: 'meal'; meal: MagicMealType; ate: boolean; note: string | null; label: string }
  | { id: string; kind: 'snack'; note: string; label: string }
  | { id: string; kind: 'mood'; mood: number; label: string }

export interface ParseResult {
  items: ParsedItem[]
}

const fmt = (n: number) => n.toLocaleString('en-IN')

const WATER_UNIT_ML: Record<string, number> = {
  ml: 1,
  l: 1000,
  ltr: 1000,
  litre: 1000,
  litres: 1000,
  liter: 1000,
  liters: 1000,
  glass: 250,
  glasses: 250,
  gilaas: 250,
  gilas: 250,
  bottle: 750,
  bottles: 750,
  botal: 750,
  sipper: 650,
  sippers: 650,
  cup: 200,
  cups: 200,
}

const HINDI_NUM_BEFORE_UNIT: [RegExp, string][] = [
  [/\b(?:aadha|adha|half)\s+(?=(?:glass|gilaas|gilas|bottle|botal|sipper|litre|liter|ltr|hour|hr|ghanta|ghante|cup)\b)/gi, '0.5 '],
  [/\bdedh\s+(?=(?:glass|gilaas|gilas|bottle|botal|sipper|litre|liter|ltr|hour|hr|ghanta|ghante|cup)\b)/gi, '1.5 '],
  [/\bdhai\s+(?=(?:glass|gilaas|gilas|bottle|botal|sipper|litre|liter|ltr|hour|hr|ghanta|ghante|cup)\b)/gi, '2.5 '],
  [/\b(?:ek|one|a)\s+(?=(?:glass|gilaas|gilas|bottle|botal|sipper|litre|liter|ltr|hour|hr|ghanta|ghante|cup|chai|coffee|tea)\b)/gi, '1 '],
  [/\b(?:do|two)\s+(?=(?:glass|glasses|gilaas|gilas|bottle|bottles|botal|sipper|sippers|litre|litres|liter|liters|hour|hours|hr|hrs|ghanta|ghante|cup|cups|chai|coffee|tea)\b)/gi, '2 '],
  [/\b(?:teen|three)\s+(?=(?:glass|glasses|gilaas|gilas|bottle|bottles|botal|sipper|sippers|litre|litres|liter|liters|hour|hours|hr|hrs|ghanta|ghante|cup|cups|chai|coffee|tea)\b)/gi, '3 '],
  [/\b(?:chaar|char|four)\s+(?=(?:glass|glasses|gilaas|gilas|bottle|bottles|botal|sipper|sippers|litre|litres|liter|liters|hour|hours|hr|hrs|ghanta|ghante|cup|cups|chai|coffee|tea)\b)/gi, '4 '],
  [/\b(?:paanch|panch|five)\s+(?=(?:glass|glasses|gilaas|gilas|bottle|bottles|botal|sipper|sippers|litre|litres|liter|liters|hour|hours|hr|hrs|ghanta|ghante|cup|cups)\b)/gi, '5 '],
  [/\b(?:chhe|che|six)\s+(?=(?:glass|glasses|gilaas|gilas|hour|hours|hr|hrs|ghanta|ghante)\b)/gi, '6 '],
  [/\b(?:saat|seven)\s+(?=(?:glass|glasses|gilaas|gilas|hour|hours|hr|hrs|ghanta|ghante)\b)/gi, '7 '],
  [/\b(?:aath|eight)\s+(?=(?:glass|glasses|gilaas|gilas|hour|hours|hr|hrs|ghanta|ghante)\b)/gi, '8 '],
  [/\b(?:nau|nine)\s+(?=(?:glass|glasses|gilaas|gilas|hour|hours|hr|hrs|ghanta|ghante)\b)/gi, '9 '],
  [/\b(?:das|ten)\s+(?=(?:glass|glasses|gilaas|gilas|hour|hours|hr|hrs|ghanta|ghante)\b)/gi, '10 '],
]

function normalize(raw: string): string {
  let text = raw.replace(/\s+/g, ' ').trim()
  for (const [re, rep] of HINDI_NUM_BEFORE_UNIT) {
    text = text.replace(re, rep)
  }
  return text
}

function capitalize(s: string): string {
  const clean = s.trim()
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : ''
}

function parseWater(text: string): number | null {
  // Mask chai / coffee / tea / milk phrases so "2 cup chai" is never counted as water
  const safe = text.replace(
    /\b\d+(?:\.\d+)?\s*(?:cup|cups|mug|mugs|glass|glasses|gilaas|gilas)?\s*(?:of\s+)?(?:chai|tea|coffee|espresso|latte|cappuccino|milk|doodh|dudh)\b/gi,
    ' ',
  )

  let total = 0
  const re =
    /\b(\d+(?:\.\d+)?)\s*(ml|ltr|litres?|liters?|l|glasses?|gilaas|gilas|bottles?|botal|sippers?|cups?)\b(?:\s+(?:of\s+)?(water|paani|pani|jal))?/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(safe)) !== null) {
    const qty = Number(m[1])
    const unit = m[2].toLowerCase()
    const explicitWater = Boolean(m[3])
    if (!Number.isFinite(qty) || qty <= 0) continue

    // Require an explicit water word for bare "cup(s)" or bare "l" to avoid false hits
    if ((unit === 'cup' || unit === 'cups') && !explicitWater) continue
    if (unit === 'l' && !explicitWater && qty > 6) continue

    const factor = WATER_UNIT_ML[unit]
    if (!factor) continue
    total += Math.round(qty * factor)
  }

  // Also catch reversed order: "paani 500ml" or "water 750"
  if (total === 0) {
    const rev = /\b(?:water|paani|pani)\s*(?:piya|pi|drank|:|=)?\s*(\d+(?:\.\d+)?)\s*(ml|ltr|litres?|liters?|l)\b/gi
    const rm = rev.exec(safe)
    if (rm) {
      const qty = Number(rm[1])
      const factor = WATER_UNIT_ML[rm[2].toLowerCase()] ?? 1
      if (Number.isFinite(qty) && qty > 0) total = Math.round(qty * factor)
    }
  }

  if (total < 50) return null
  return Math.min(3000, total)
}

function parseSteps(text: string): number | null {
  const kMatch = /\b(\d+(?:\.\d+)?)\s*k\s*(?:steps?|kadam)\b/i.exec(text)
  if (kMatch) {
    const val = Math.round(Number(kMatch[1]) * 1000)
    if (val >= 100 && val <= 100000) return val
  }

  const fwd = /\b(\d[\d,]*)\s*(?:steps?|kadam)\b/i.exec(text)
  if (fwd) {
    const val = Math.round(Number(fwd[1].replace(/,/g, '')))
    if (val >= 100 && val <= 100000) return val
  }

  const rev = /\b(?:steps?|kadam)\s*(?:is|are|hui|huye|kiye|:|=)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\b/i.exec(text)
  if (rev) {
    const base = Number(rev[1].replace(/,/g, ''))
    const val = Math.round(rev[2] ? base * 1000 : base)
    if (val >= 100 && val <= 100000) return val
  }

  return null
}

function parseWorkoutMinutes(text: string): number | null {
  const acts =
    'walk|walked|walking|run|ran|running|jog|jogged|jogging|gym|workout|worked out|exercise|exercised|cycling|cycled|cycle|yoga|swim|swimming|cardio|stretching|badminton|cricket|football|dance|dancing'
  const units = 'minutes?|mins?|min|m|hours?|hrs?|hr|ghante|ghanta'

  let total = 0
  const fwd = new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*(${units})\\s*(?:of\\s+)?(?:${acts})\\b`, 'gi')
  let m: RegExpExecArray | null
  while ((m = fwd.exec(text)) !== null) {
    const qty = Number(m[1])
    const isHr = /^(?:h|g)/i.test(m[2])
    if (Number.isFinite(qty) && qty > 0) total += Math.round(isHr ? qty * 60 : qty)
  }

  if (total === 0) {
    const rev = new RegExp(`\\b(?:${acts})\\s*(?:for\\s+|kiya\\s+|kari\\s+|khela\\s+|for\\s+)?(\\d+(?:\\.\\d+)?)\\s*(${units})\\b`, 'gi')
    while ((m = rev.exec(text)) !== null) {
      const qty = Number(m[1])
      const isHr = /^(?:h|g)/i.test(m[2])
      if (Number.isFinite(qty) && qty > 0) total += Math.round(isHr ? qty * 60 : qty)
    }
  }

  if (total < 5) return null
  return Math.min(360, total)
}

function parseSleepHours(text: string): number | null {
  const fwd = /\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|h|ghante|ghanta)\s*(?:of\s+)?(?:sleep|neend|nind|soya|soyi|slept)\b/i.exec(text)
  if (fwd) {
    const hrs = Number(fwd[1])
    if (hrs >= 1 && hrs <= 18) return Number(hrs.toFixed(1))
  }

  const rev = /\b(?:sleep|slept|neend|nind|soya|soyi)\s*(?:for\s+|tha\s+|thi\s+|:|=)?\s*(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|h|ghante|ghanta)?\b/i.exec(text)
  if (rev) {
    const hrs = Number(rev[1])
    if (hrs >= 1 && hrs <= 18) return Number(hrs.toFixed(1))
  }

  return null
}

function parseWeight(text: string): number | null {
  const fwd = /\b(?:weight|wajan|vajan|weighed)\s*(?:is|hai|:|=)?\s*(\d{2,3}(?:\.\d{1,2})?)\s*(?:kgs?|kilo)?\b/i.exec(text)
  if (fwd) {
    const kg = Number(fwd[1])
    if (kg >= 30 && kg <= 300) return Number(kg.toFixed(1))
  }

  const rev = /\b(\d{2,3}(?:\.\d{1,2})?)\s*(?:kgs?|kilo)\b/i.exec(text)
  if (rev) {
    const kg = Number(rev[1])
    if (kg >= 30 && kg <= 300) return Number(kg.toFixed(1))
  }

  return null
}

function parseCaffeine(text: string): number | null {
  let cups = 0
  const qtyRe = /\b(\d+)\s*(?:cups?|mugs?|glasses?|gilaas|gilas)?\s*(?:of\s+)?(?:chai|tea|coffee|espresso|latte|cappuccino|black coffee|cold coffee)\b/gi
  let m: RegExpExecArray | null
  while ((m = qtyRe.exec(text)) !== null) {
    const n = Number(m[1])
    if (n >= 1 && n <= 10) cups += n
  }
  if (cups > 0) return Math.min(10, cups)

  // Single unnumbered mention like "had chai" or "coffee pi"
  if (/\b(?:chai|coffee|espresso|latte|cappuccino)\b/i.test(text) && !/\bno\s+(?:chai|coffee|caffeine)\b/i.test(text)) {
    return 1
  }
  return null
}

const MOOD_META: Record<number, { emoji: string; name: string }> = {
  5: { emoji: '😄', name: 'Great' },
  4: { emoji: '🙂', name: 'Good' },
  3: { emoji: '😐', name: 'Okay' },
  2: { emoji: '😔', name: 'Low' },
  1: { emoji: '😣', name: 'Awful' },
}

function parseMood(text: string): number | null {
  const lower = text.toLowerCase()
  const hasMoodContext = /\b(?:mood|feeling|feel|felt|lag raha|lag rahi|aaj|today|i'm|i am|im|hoon|hun)\b/i.test(lower)

  if (/\b(?:not good|not great|accha nahi|achha nahi|acha nahi|theek nahi|thik nahi|mood off|mood kharab|kharab mood)\b/i.test(lower)) {
    return 2
  }
  if (/\b(?:awful|terrible|horrible|worst|miserable|exhausted|crying|bahut bura|bohot bura|bimar|beemar|bukhar)\b/i.test(lower)) {
    return 1
  }
  if (/\b(?:tired|stressed|anxious|drained|cranky|thaka|thaki|thakan|udaas|udas|headache|cramps|overwhelmed|sad|low energy|mood low)\b/i.test(lower)) {
    return 2
  }
  if (/\b(?:mast|badiya|badhiya|zabardast|awesome|amazing|fantastic|ecstatic|khush|super happy|energetic)\b/i.test(lower)) {
    return 5
  }
  if (hasMoodContext) {
    if (/\b(?:great|happy|best|lovely|solid)\b/i.test(lower)) return 5
    if (/\b(?:good|nice|chill|calm|peaceful|relaxed|fresh|accha|achha|acha|fine|motivated)\b/i.test(lower)) return 4
    if (/\b(?:okay|ok|alright|average|neutral|theek|thik|normal|meh)\b/i.test(lower)) return 3
    if (/\b(?:low|bad|dull|rough|sleepy|bored)\b/i.test(lower)) return 2
  }
  return null
}

const STOP_CLAUSE =
  /\s*(?:[,;.]|\b(?:aur|and|plus|then|phir|fir)\s+(?=\d|lunch|dinner|breakfast|nashta|naashta|snack|snacks|mood|feeling|steps|kadam|walk|gym|workout|yoga|run|sleep|neend|weight|wajan|paani|pani|water|chai|coffee|skipped|missed)\b|\b(?:mood|steps|kadam|sleep|neend|weight|wajan|skipped|missed|breakfast|nashta|naashta|lunch|dinner|snacks?)\b)/i

function cleanDish(raw: string): string {
  const cut = raw.split(STOP_CLAUSE)[0] ?? ''
  const stripped = cut
    .replace(/^(?:mein|me|mai|for|had|ate|was|is|pe|ko|:|-)+\s+/gi, '')
    .replace(/\b(?:khaya|khayi|khaye|kiya|kiye|liya|liye|tha|thi|the|hai|hu|hoon)\b$/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  return capitalize(stripped).slice(0, 120)
}

function parseMeals(text: string): ParsedItem[] {
  const items: ParsedItem[] = []
  const mealDefs: { key: MagicMealType; label: string; aliases: string }[] = [
    { key: 'breakfast', label: 'Breakfast', aliases: 'breakfast|nashta|naashta|bf' },
    { key: 'lunch', label: 'Lunch', aliases: 'lunch' },
    { key: 'dinner', label: 'Dinner', aliases: 'dinner|supper' },
  ]

  for (const def of mealDefs) {
    const skipRe = new RegExp(
      `\\b(?:(?:skipped|skip|missed|no|didn'?t\\s+(?:eat|have))\\s+(?:${def.aliases})|(?:${def.aliases})\\s+(?:skip|skipped|missed|nahi\\s+kiya|nahi\\s+khaya))\\b`,
      'i',
    )
    if (skipRe.test(text)) {
      items.push({
        id: `meal-${def.key}`,
        kind: 'meal',
        meal: def.key,
        ate: false,
        note: null,
        label: `${def.label}: Skipped`,
      })
      continue
    }

    const hitRe = new RegExp(`\\b(?:${def.aliases})\\b\\s*([^\\n]*)`, 'i')
    const match = hitRe.exec(text)
    if (match) {
      const note = cleanDish(match[1] ?? '')
      items.push({
        id: `meal-${def.key}`,
        kind: 'meal',
        meal: def.key,
        ate: true,
        note: note || null,
        label: note ? `${def.label}: ${note}` : `${def.label}: Ate`,
      })
    }
  }

  // Snacks
  const snackRe = /\b(?:snacks?|munching)\b\s*([^\n]*)/i
  const sm = snackRe.exec(text)
  if (sm) {
    const note = cleanDish(sm[1] ?? '')
    items.push({
      id: 'snack-0',
      kind: 'snack',
      note: note || 'Snack',
      label: note ? `Snack: ${note}` : 'Snack',
    })
  }

  return items
}

export function parseMagicInput(raw: string): ParseResult {
  const trimmed = raw.trim()
  if (trimmed.length < 2) return { items: [] }

  const text = normalize(trimmed)
  const items: ParsedItem[] = []

  const waterMl = parseWater(text)
  if (waterMl !== null) {
    items.push({ id: 'water', kind: 'water', ml: waterMl, label: `💧 +${fmt(waterMl)} ml` })
  }

  const steps = parseSteps(text)
  if (steps !== null) {
    items.push({ id: 'steps', kind: 'steps', steps, label: `👟 ${fmt(steps)} steps` })
  }

  const workoutMin = parseWorkoutMinutes(text)
  if (workoutMin !== null) {
    items.push({ id: 'workout', kind: 'workout_minutes', minutes: workoutMin, label: `🏋️ ${workoutMin}m workout` })
  }

  const sleepHrs = parseSleepHours(text)
  if (sleepHrs !== null) {
    items.push({ id: 'sleep', kind: 'sleep_hours', hours: sleepHrs, label: `🌙 ${sleepHrs}h sleep` })
  }

  const weightKg = parseWeight(text)
  if (weightKg !== null) {
    items.push({ id: 'weight', kind: 'weight', kg: weightKg, label: `⚖️ ${weightKg} kg` })
  }

  const meals = parseMeals(text)
  items.push(...meals)

  const caffeine = parseCaffeine(text)
  if (caffeine !== null) {
    items.push({
      id: 'caffeine',
      kind: 'caffeine_cups',
      cups: caffeine,
      label: `☕ ${caffeine} ${caffeine === 1 ? 'cup' : 'cups'}`,
    })
  }

  const mood = parseMood(text)
  if (mood !== null) {
    const meta = MOOD_META[mood]
    items.push({ id: 'mood', kind: 'mood', mood, label: `${meta.emoji} Mood: ${meta.name}` })
  }

  return { items }
}