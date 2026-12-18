// Multi-stage on-device Hinglish, Devanagari & English health log parser
// (runs inside magicParser.worker.ts). Zero external APIs, zero model downloads.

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
const fmtCups = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ''))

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
  bottle: 750,
  bottles: 750,
  sipper: 650,
  sippers: 650,
  cup: 200,
  cups: 200,
}

const DEVANAGARI_MAP: [RegExp, string][] = [
  [/पानी|पानि|जल|नीर/g, ' water '],
  [/गिलास|ग्लास|गलास/g, ' glass '],
  [/बोतल|बॉटल/g, ' bottle '],
  [/सिपर/g, ' sipper '],
  [/कप/g, ' cup '],
  [/चाय|कॉफी/g, ' chai '],
  [/कदम|स्टेप्स/g, ' steps '],
  [/घंटे|घंटा|घण्टे|घण्टा/g, ' hours '],
  [/मिनट/g, ' min '],
  [/नींद|सोया|सोयी|सोई/g, ' sleep '],
  [/वजन|वज़न|किलो/g, ' weight '],
  [/नाश्ता|नास्ता|ब्रेकफास्ट/g, ' breakfast '],
  [/लंच|दोपहर का खाना/g, ' lunch '],
  [/डिनर|रात का खाना/g, ' dinner '],
  [/स्नैक्स|स्नैक/g, ' snack '],
  [/मूड/g, ' mood '],
  [/मस्त|बढ़िया|बढिया|ज़बरदस्त/g, ' mast '],
  [/अच्छा|अच्छी|ठीक/g, ' accha '],
  [/थकान|थका|थकी|उदास|खराब/g, ' tired '],
  [/नहीं|nahi|nhi|nai/g, ' nahi '],
  [/आधा|आधी/g, ' 0.5 '],
  [/डेढ़/g, ' 1.5 '],
  [/ढाई/g, ' 2.5 '],
  [/साढ़े/g, ' saade '],
  [/पौने/g, ' paune '],
  [/एक/g, ' 1 '],
  [/दो/g, ' 2 '],
  [/तीन/g, ' 3 '],
  [/चार/g, ' 4 '],
  [/पांच|पाँच/g, ' 5 '],
  [/छह|छः|छे/g, ' 6 '],
  [/सात/g, ' 7 '],
  [/आठ/g, ' 8 '],
  [/नौ/g, ' 9 '],
  [/दस/g, ' 10 '],
  [/बीस/g, ' 20 '],
  [/तीस/g, ' 30 '],
  [/चालीस/g, ' 40 '],
  [/पचास/g, ' 50 '],
  [/साठ/g, ' 60 '],
]

const PHONETIC_REPLACEMENTS: [RegExp, string][] = [
  [/[।॥]/g, ' '],
  [/\b(?:uh|um|umm|erm|yaar|arre|are|bhai|bro|ji|please|pls|plz)\b/gi, ' '],
  // Collapse stretched vowels in common Hinglish words (paaani -> paani, chaaai -> chai)
  [/\bpa+n+i+\b|\bpa+a+n+i+\b|\bpon+i+\b|\bjal+\b|\bneer+\b|\bpaniye+\b/gi, 'water'],
  [/\bg+i+la+s+\b|\bg+l+a+s+\b|\bg+l+s+\b|\bg+i+la+z+\b|\bg+i+l+a+s+\b/gi, 'glass'],
  [/\bb+o+t+a+l+\b|\bb+o+t+l+e*\b|\bb+o+t+t+e+l+\b|\bbottles\b/gi, 'bottle'],
  [/\bs+i+p+e+r+\b|\bs+i+p+r+\b|\bsippers\b/gi, 'sipper'],
  [/\b(?:ltrs?|litr|leter|liters?|litres?)\b/gi, 'litre'],
  [/\bch+a+i+\b|\bch+a+y+e*\b|\bk+o+f+f+e+e+\b|\bk+a+f+i+\b|\bc+o+f+e+e+\b/gi, 'chai'],
  [/\b(?:chaas|chhaas|chhas|buttermilk)\b/gi, 'buttermilk'],
  [/\b(?:kadam|kadm|kadams|stepz|stps|stepts)\b/gi, 'steps'],
  [/\b(?:ghanta|ghante|ghanty|ghnte|ghnta|hrs?|hr|hours?)\b/gi, 'hour'],
  [/\b(?:mins?|mints?|minute|minit|minuts)\b/gi, 'min'],
  [/\b(?:neend|nind|nid|nend|soya|soyi|soye|soyai|slept|sleeping)\b/gi, 'sleep'],
  [/\b(?:wajan|vajan|wazan|wajun|kgs?|kilos?|kilogram)\b/gi, 'kg'],
  [/\b(?:walked|walking|walks|tahla|tehla|ghuma|ghooma|ghumi)\b/gi, 'walk'],
  [/\b(?:cycled|cycling|cycle|saikal|bicycle)\b/gi, 'cycling'],
  [/\b(?:worked\s*out|workouts|kasrat|vyayam|gymming)\b/gi, 'workout'],
  [/\b(?:yogaa|pranayam)\b/gi, 'yoga'],
  [/\b(?:nashta|naashta|nasta|nastha|breakfast|bfast)\b/gi, 'breakfast'],
  [/\b(?:lunchh|lonch|dopahar\s+ka\s+khana)\b/gi, 'lunch'],
  [/\b(?:diner|dinnerz|raat\s+ka\s+khana|supper)\b/gi, 'dinner'],
  [/\b(?:snaks|snax|snacks?|munchies)\b/gi, 'snack'],
  [/\b(?:daal|dhal)\b/gi, 'dal'],
  [/\b(?:chawal|chaval|chaawal|rice)\b/gi, 'rice'],
  [/\b(?:chappati|chapati|phulka|fulka|roti|rotis|paratha|paranthe|parantha)\b/gi, 'roti'],
  [/\b(?:sabzi|sabji|subzi|bhaji|shaak)\b/gi, 'sabzi'],
  [/\b(?:vadapav|wada\s*pav|vada\s*paav)\b/gi, 'vada pav'],
  [/\b(?:pavbhaji|paav\s*bhaji)\b/gi, 'pav bhaji'],
  [/\b(?:moody|mude|mud)\b/gi, 'mood'],
  [/\b(?:mastt|masst|badiya|badhiya|badia|zabardast|jabardast|jhakaas|jakkas)\b/gi, 'mast'],
  [/\b(?:accha|achha|acha|achaa|acchha|achhe|theek|thik|theak|teek)\b/gi, 'accha'],
  [/\b(?:thakan|thaka|thaki|thakela|thakeli|kamzori|kamjor|sust|susti|alas|aalsi)\b/gi, 'tired'],
  [/\b(?:udaas|udas|dukhi|dukh|pareshan|tension|stress|stressed|ghabrahat)\b/gi, 'stressed'],
  [/\b(?:kharab|bekar|bura|bure|bimar|beemar|bukhar|dard)\b/gi, 'awful'],
  [/\b(?:aadha|adha|aadhi|adhi|half)\b/gi, '0.5'],
  [/\b(?:dedh|ded)\b/gi, '1.5'],
  [/\b(?:dhai|dhaii)\b/gi, '2.5'],
]

const NUMBER_WORDS: Record<string, number> = {
  ek: 1, one: 1, a: 1, an: 1,
  do: 2, two: 2, dono: 2,
  teen: 3, tin: 3, three: 3, teeno: 3,
  chaar: 4, char: 4, four: 4,
  paanch: 5, panch: 5, five: 5,
  chhe: 6, che: 6, chhah: 6, six: 6,
  saat: 7, sat: 7, seven: 7,
  aath: 8, ath: 8, eight: 8,
  nau: 9, no: 9, nine: 9,
  das: 10, dus: 10, ten: 10,
  gyarah: 11, eleven: 11,
  barah: 12, twelve: 12,
  pandrah: 15, fifteen: 15,
  bees: 20, bis: 20, twenty: 20,
  pachees: 25, pachis: 25,
  tees: 30, tis: 30, thirty: 30,
  chalees: 40, chalis: 40, forty: 40,
  pachaas: 50, pachas: 50, fifty: 50,
  saath: 60, sath: 60, sixty: 60,
  sattar: 70, seventy: 70,
  assi: 80, eighty: 80,
  nabbe: 90, ninety: 90,
  sau: 100, sou: 100, hundred: 100,
}

const UNIT_NOUNS =
  '(?:glass|glasses|bottle|bottles|sipper|sippers|litre|litres|ml|hour|hours|min|steps|cup|cups|chai|coffee|buttermilk)'

function replaceNumberWordsBeforeUnits(text: string): string {
  const compoundRe = new RegExp(
    `\\b(bees|bis|tees|tis|chalees|chalis|pachaas|pachas|saath|sath)\\s+(ek|do|teen|tin|chaar|char|paanch|panch|chhe|che|saat|sat|aath|ath|nau)\\s+(?=${UNIT_NOUNS}\\b)`,
    'gi',
  )
  let out = text.replace(compoundRe, (_, t, o) => {
    const tv = NUMBER_WORDS[t.toLowerCase()] ?? 0
    const ov = NUMBER_WORDS[o.toLowerCase()] ?? 0
    return `${tv + ov} `
  })

  const wordKeys = Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join('|')
  const singleRe = new RegExp(`\\b(${wordKeys})\\s+(?=${UNIT_NOUNS}\\b)`, 'gi')
  out = out.replace(singleRe, (_, w) => `${NUMBER_WORDS[w.toLowerCase()]} `)

  out = out.replace(/\b(\d+(?:\.\d+)?)\s*(?:hazaar|hajar|thousand)\s*(?=steps?\b)/gi, (_, n) => `${Math.round(Number(n) * 1000)} `)
  return out
}

function normalize(raw: string): string {
  let text = raw.toLowerCase()
  for (const [re, rep] of DEVANAGARI_MAP) text = text.replace(re, rep)
  for (const [re, rep] of PHONETIC_REPLACEMENTS) text = text.replace(re, rep)
  text = text.replace(/\bsaade\s+(\d+(?:\.\d+)?)\b/gi, (_, n: string) => `${Number(n) + 0.5}`)
  text = text.replace(/\bpaune\s+(\d+(?:\.\d+)?)\b/gi, (_, n: string) => `${Math.max(0.25, Number(n) - 0.25)}`)
  text = text.replace(/\s+/g, ' ').trim()
  text = replaceNumberWordsBeforeUnits(text)
  return text
}

function capitalize(s: string): string {
  const clean = s.trim()
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : ''
}

function parseWater(text: string): number | null {
  const safe = text.replace(
    /\b\d+(?:\.\d+)?\s*(?:cup|cups|glass|bottle|sipper)?\s*(?:of\s+)?(?:chai|buttermilk)\b/gi,
    ' ',
  )

  let total = 0
  const re = /\b(\d+(?:\.\d+)?)\s*(ml|litre|l|glass|bottle|sipper|cup)\b(?:\s+(?:of\s+)?water)?/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(safe)) !== null) {
    const qty = Number(m[1])
    const unit = m[2].toLowerCase()
    const explicitWater = Boolean(m[3])
    if (!Number.isFinite(qty) || qty <= 0) continue
    if (unit === 'cup' && !explicitWater) continue
    if (unit === 'l' && !explicitWater && qty > 6) continue
    const factor = WATER_UNIT_ML[unit]
    if (!factor) continue
    total += Math.round(qty * factor)
  }

  if (total === 0) {
    const rev = /\bwater\s*(?:piya|pi|drank|liya|li|:|=)?\s*(\d+(?:\.\d+)?)\s*(ml|litre|l|glass|bottle|sipper)?\b/gi
    const rm = rev.exec(safe)
    if (rm) {
      const qty = Number(rm[1])
      const factor = WATER_UNIT_ML[(rm[2] ?? 'ml').toLowerCase()] ?? 250
      if (Number.isFinite(qty) && qty > 0) total = Math.round(qty * factor)
    }
  }

  if (total === 0 && /\b(?:water\s+(?:piya|pi|pina|peena|drank|liya|li)|piya\s+water)\b/i.test(safe)) {
    total = 250
  }

  if (total < 50) return null
  return Math.min(3000, total)
}

function parseSteps(text: string): number | null {
  const kMatch = /\b(\d+(?:\.\d+)?)\s*k\s*steps?\b/i.exec(text)
  if (kMatch) {
    const val = Math.round(Number(kMatch[1]) * 1000)
    if (val >= 100 && val <= 100000) return val
  }
  const fwd = /\b(\d[\d,]*)\s*steps?\b/i.exec(text)
  if (fwd) {
    const val = Math.round(Number(fwd[1].replace(/,/g, '')))
    if (val >= 100 && val <= 100000) return val
  }
  const rev = /\bsteps?\s*(?:is|are|hui|huye|kiye|:|=)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\b/i.exec(text)
  if (rev) {
    const base = Number(rev[1].replace(/,/g, ''))
    const val = Math.round(rev[2] ? base * 1000 : base)
    if (val >= 100 && val <= 100000) return val
  }
  return null
}

function parseWorkoutMinutes(text: string): number | null {
  const acts = 'walk|run|ran|jog|gym|workout|exercise|cycling|yoga|swim|swimming|cardio|stretching|badminton|cricket|football|dance'
  const units = 'min|hour'

  let total = 0
  const fwd = new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*(${units})\\s*(?:of\\s+)?(?:${acts})\\b`, 'gi')
  let m: RegExpExecArray | null
  while ((m = fwd.exec(text)) !== null) {
    const qty = Number(m[1])
    const isHr = m[2].toLowerCase() === 'hour'
    if (Number.isFinite(qty) && qty > 0) total += Math.round(isHr ? qty * 60 : qty)
  }

  if (total === 0) {
    const rev = new RegExp(`\\b(?:${acts})\\s*(?:for\\s+|kiya\\s+|kari\\s+|khela\\s+)?(\\d+(?:\\.\\d+)?)\\s*(${units})\\b`, 'gi')
    while ((m = rev.exec(text)) !== null) {
      const qty = Number(m[1])
      const isHr = m[2].toLowerCase() === 'hour'
      if (Number.isFinite(qty) && qty > 0) total += Math.round(isHr ? qty * 60 : qty)
    }
  }

  if (total < 5) return null
  return Math.min(360, total)
}

function parseSleepHours(text: string): number | null {
  const fwd = /\b(\d+(?:\.\d+)?)\s*hour\s*(?:of\s+)?sleep\b/i.exec(text)
  if (fwd) {
    const hrs = Number(fwd[1])
    if (hrs >= 1 && hrs <= 18) return Number(hrs.toFixed(1))
  }
  const rev = /\bsleep\s*(?:for\s+|tha\s+|thi\s+|:|=)?\s*(\d+(?:\.\d+)?)\s*hour?\b/i.exec(text)
  if (rev) {
    const hrs = Number(rev[1])
    if (hrs >= 1 && hrs <= 18) return Number(hrs.toFixed(1))
  }
  return null
}

function parseWeight(text: string): number | null {
  const fwd = /\b(?:weight|weighed)\s*(?:is|hai|:|=)?\s*(\d{2,3}(?:\.\d{1,2})?)\s*kg?\b/i.exec(text)
  if (fwd) {
    const kg = Number(fwd[1])
    if (kg >= 30 && kg <= 300) return Number(kg.toFixed(1))
  }
  const rev = /\b(\d{2,3}(?:\.\d{1,2})?)\s*kg\b/i.exec(text)
  if (rev) {
    const kg = Number(rev[1])
    if (kg >= 30 && kg <= 300) return Number(kg.toFixed(1))
  }
  return null
}

function parseCaffeine(text: string): number | null {
  let cups = 0
  const qtyRe = /\b(\d+(?:\.\d+)?)\s*(?:cup|glass)?\s*(?:of\s+)?chai\b/gi
  let m: RegExpExecArray | null
  while ((m = qtyRe.exec(text)) !== null) {
    const n = Number(m[1])
    if (Number.isFinite(n) && n > 0 && n <= 10) cups += n
  }
  if (cups > 0) return Math.min(10, Number(cups.toFixed(1)))
  if (/\bchai\b/i.test(text) && !/\bno\s+chai\b/i.test(text)) return 1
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
  const hasCtx = /\b(?:mood|feeling|feel|felt|lag raha|lag rahi|aaj|today|i'm|i am|im|hoon|hun)\b/i.test(text)
  if (/\b(?:not good|not great|accha nahi|mood off|mood kharab|kharab mood)\b/i.test(text)) return 2
  if (/\b(?:awful|terrible|horrible|worst|miserable|exhausted|crying)\b/i.test(text)) return 1
  if (/\b(?:tired|stressed|anxious|drained|cranky|headache|cramps|overwhelmed|sad|low energy)\b/i.test(text)) return 2
  if (/\b(?:mast|awesome|amazing|fantastic|ecstatic|khush|super happy|energetic)\b/i.test(text)) return 5
  if (hasCtx) {
    if (/\b(?:great|happy|best|lovely|solid)\b/i.test(text)) return 5
    if (/\b(?:good|nice|chill|calm|peaceful|relaxed|fresh|accha|fine|motivated)\b/i.test(text)) return 4
    if (/\b(?:okay|ok|alright|average|neutral|meh)\b/i.test(text)) return 3
    if (/\b(?:low|bad|dull|rough|sleepy|bored)\b/i.test(text)) return 2
  }
  return null
}

const STOP_CLAUSE =
  /\s*(?:[,;.]|\b(?:aur|and|plus|then|phir|fir)\s+(?=\d|lunch|dinner|breakfast|snack|mood|feeling|steps|walk|gym|workout|yoga|run|sleep|weight|water|chai|skipped|missed)\b|\b(?:mood|steps|sleep|weight|skipped|missed|breakfast|lunch|dinner|snack)\b)/i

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
    { key: 'breakfast', label: 'Breakfast', aliases: 'breakfast|bfast' },
    { key: 'lunch', label: 'Lunch', aliases: 'lunch' },
    { key: 'dinner', label: 'Dinner', aliases: 'dinner' },
  ]

  for (const def of mealDefs) {
    const skipRe = new RegExp(
      `\\b(?:(?:skipped|skip|missed|no|didn'?t\\s+(?:eat|have))\\s+(?:${def.aliases})|(?:${def.aliases})\\s+(?:skip|skipped|missed|nahi\\s+kiya|nahi\\s+khaya))\\b`,
      'i',
    )
    if (skipRe.test(text)) {
      items.push({ id: `meal-${def.key}`, kind: 'meal', meal: def.key, ate: false, note: null, label: `${def.label}: Skipped` })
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

  const snackRe = /\b(?:snack|munchies)\b\s*([^\n]*)/i
  const sm = snackRe.exec(text)
  if (sm) {
    const note = cleanDish(sm[1] ?? '')
    items.push({ id: 'snack-0', kind: 'snack', note: note || 'Snack', label: note ? `Snack: ${note}` : 'Snack' })
  }

  return items
}

export function parseMagicInput(raw: string): ParseResult {
  const trimmed = raw.trim()
  if (trimmed.length < 2) return { items: [] }

  const text = normalize(trimmed)
  const items: ParsedItem[] = []

  const waterMl = parseWater(text)
  if (waterMl !== null) items.push({ id: 'water', kind: 'water', ml: waterMl, label: `💧 +${fmt(waterMl)} ml` })

  const steps = parseSteps(text)
  if (steps !== null) items.push({ id: 'steps', kind: 'steps', steps, label: `👟 ${fmt(steps)} steps` })

  const workoutMin = parseWorkoutMinutes(text)
  if (workoutMin !== null) items.push({ id: 'workout', kind: 'workout_minutes', minutes: workoutMin, label: `🏋️ ${workoutMin}m workout` })

  const sleepHrs = parseSleepHours(text)
  if (sleepHrs !== null) items.push({ id: 'sleep', kind: 'sleep_hours', hours: sleepHrs, label: `🌙 ${sleepHrs}h sleep` })

  const weightKg = parseWeight(text)
  if (weightKg !== null) items.push({ id: 'weight', kind: 'weight', kg: weightKg, label: `⚖️ ${weightKg} kg` })

  items.push(...parseMeals(text))

  const caffeine = parseCaffeine(text)
  if (caffeine !== null) {
    const label = fmtCups(caffeine)
    items.push({
      id: 'caffeine',
      kind: 'caffeine_cups',
      cups: caffeine,
      label: `☕ ${label} ${caffeine === 1 ? 'cup' : 'cups'}`,
    })
  }

  const mood = parseMood(text)
  if (mood !== null) {
    const meta = MOOD_META[mood]
    items.push({ id: 'mood', kind: 'mood', mood, label: `${meta.emoji} Mood: ${meta.name}` })
  }

  return { items }
}