import { extractSkills } from './skills'

// ============================================================
// Reads a pasted resume in the browser: skills with the same dictionary the
// scorer uses for postings (lib/skills.ts), years of experience and a city
// with a few plain rules. Nothing here sends or stores the text.
//
// Supported: English text, and Japanese text for the years ("経験5年",
// "2019年4月〜現在") and the cities below. Skills are found by their Latin
// names (Java, AWS, React…) in either language; Japanese spellings such as
// 「ジャバ」 are not in the dictionary and are not found.
// ============================================================

export type ResumeExtract = {
  skills: string[]
  /** Years of experience, or null when the text gives no clue. */
  years: number | null
  /** How the years were found: a stated number, or the span of dated roles. */
  yearsFrom: 'stated' | 'dates' | null
  /** A known city named in the text, or null. */
  location: string | null
}

/** Longest text read; a resume is a few pages at most. */
export const RESUME_MAX_CHARS = 20_000

// "6 years of experience", "6+ years' professional experience", "over 6 yrs experience".
const STATED_EN = /(\d{1,2})\s*\+?\s*(?:years?|yrs?)['’]?\s+(?:of\s+)?(?:[\w-]+\s+){0,4}?(?:experience|exp\b)/gi
// "経験5年", "実務経験 5 年", "開発経験：5年以上", "5年以上の開発経験", "エンジニア歴5年".
const STATED_JA = [/(?:経験|歴)\s*[:：]?\s*(?:約|およそ)?\s*(\d{1,2})\s*年/g, /(\d{1,2})\s*年(?:以上)?(?:間)?の?[^\d\n。、]{0,8}経験/g]
const YEAR = '(?<!\\d)((?:19|20)\\d{2})(?!\\d)'
const MONTH_PART = '(?:\\s*年)?(?:\\s*[/.]\\s*\\d{1,2}|\\s*\\d{1,2}\\s*月)?'
// "2019 – 2021", "2019/04 - Present", "Apr 2021 to now", "2019年4月〜現在".
const RANGE = new RegExp(
  `${YEAR}${MONTH_PART}\\s*(?:-|–|—|~|〜|～|to)\\s*(?:[A-Za-z]{3,9}\\.?\\s+)?((?:19|20)\\d{2}|present|current|now|today|現在|現職|至今)`,
  'gi',
)

const CITIES: [RegExp, string][] = [
  [/\bvancouver\b|バンクーバー/i, 'Vancouver, BC'],
  [/\bburnaby\b/i, 'Burnaby, BC'],
  [/\brichmond,?\s*(?:bc|b\.c\.|british columbia)\b/i, 'Richmond, BC'],
  [/\bsurrey,?\s*(?:bc|b\.c\.|british columbia)\b/i, 'Surrey, BC'],
  [/\bvictoria,?\s*(?:bc|b\.c\.|british columbia)\b/i, 'Victoria, BC'],
  [/\btoronto\b|トロント/i, 'Toronto, ON'],
  [/\bmontr[eé]al\b|モントリオール/i, 'Montreal, QC'],
  [/\bcalgary\b|カルガリー/i, 'Calgary, AB'],
  [/\bottawa\b|オタワ/i, 'Ottawa, ON'],
  [/\btokyo\b|東京/i, 'Tokyo'],
  [/\bosaka\b|大阪/i, 'Osaka'],
]

function statedYears(text: string): number | null {
  const found: number[] = []
  for (const re of [STATED_EN, ...STATED_JA]) {
    for (const m of text.matchAll(re)) {
      const n = Number(m[1])
      if (n > 0 && n <= 40) found.push(n)
    }
  }
  // A resume may say "2 years of React" and "8 years of experience": the total is the largest.
  return found.length ? Math.max(...found) : null
}

/** Years covered by dated roles, overlaps counted once (whole years only). */
function datedYears(text: string, thisYear: number): number | null {
  const spans: [number, number][] = []
  for (const m of text.matchAll(RANGE)) {
    const start = Number(m[1])
    const end = /^\d+$/.test(m[2]) ? Number(m[2]) : thisYear
    if (start <= end && end <= thisYear && start >= thisYear - 50) spans.push([start, end])
  }
  if (spans.length === 0) return null
  spans.sort((a, b) => a[0] - b[0])
  let total = 0
  let [cs, ce] = spans[0]
  for (const [s, e] of spans.slice(1)) {
    if (s <= ce) ce = Math.max(ce, e)
    else {
      total += ce - cs
      ;[cs, ce] = [s, e]
    }
  }
  total += ce - cs
  return Math.min(40, total)
}

export function extractResume(raw: string, thisYear: number = new Date().getFullYear()): ResumeExtract {
  const text = raw.slice(0, RESUME_MAX_CHARS)
  const stated = statedYears(text)
  const dated = stated === null ? datedYears(text, thisYear) : null
  return {
    skills: extractSkills(text),
    years: stated ?? dated,
    yearsFrom: stated !== null ? 'stated' : dated !== null ? 'dates' : null,
    location: CITIES.find(([re]) => re.test(text))?.[1] ?? null,
  }
}
