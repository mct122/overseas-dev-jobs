// Reads a salary out of pasted posting text, so the pay rule can run on pasted
// postings too (Adzuna sends salaries as numbers; pasted and job-board postings
// have only text).
//
// The profile's minimum is CAD per year, so every result is CAD per year:
// - "$", "C$", "CA$", "CAD" or no currency at all is read as CAD (the tool is
//   for jobs in Canada). Text with no currency counts only after a word such as
//   "salary" or "pay", so "3-5 years" is never read as pay.
// - USD ("US$", "USD") is not converted: a USD amount is skipped, so a posting
//   that lists only USD counts as having no salary and the pay rule stays
//   neutral instead of guessing an exchange rate. A posting that lists both
//   (a US range and a Canadian range) uses the CAD one.
// - An hourly rate is turned into a yearly one at 40 hours x 52 weeks.
// - Anything outside a plausible range (yearly 20,000-1,000,000, hourly
//   10-500) is ignored.

/** 40 hours a week, 52 weeks a year. */
export const HOURS_PER_YEAR = 2080

const YEAR_MIN = 20_000
const YEAR_MAX = 1_000_000
const HOUR_MIN = 10
const HOUR_MAX = 500

const NUM = String.raw`(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(?:\s*([kK]))?`
const CUR_BEFORE = String.raw`(US\$|USD\s*|CA\$|C\$|CAD\s*|\$)?`
const CUR_AFTER = String.raw`(?:\s*(USD|CAD))?`
const RANGE = String.raw`(?:\s*(?:-|–|—|to)\s*${CUR_BEFORE}${NUM})?`
const PERIOD = String.raw`(?:\s*(?:\/\s*|per\s+|an?\s+)(hour|hr|h|year|yr|annum|annually)\b|\s+(hourly|annually))?`
const MONEY = new RegExp(`${CUR_BEFORE}${NUM}${RANGE}${CUR_AFTER}${PERIOD}`, 'gi')
const PAY_WORD = /\b(salary|compensation|pay|wage|rate|base)\b[^.\n]{0,40}$/i
/** Money that is not pay: "$50,000 signing bonus", "$2,000 learning budget". */
const NOT_PAY = /^\s*(signing|sign-on|bonus|budget|stipend|allowance|funding|raised|revenue|in funding|equity)\b/i

export type PostedPay = { salaryMin: number; salaryMax: number }

function amount(digits: string, k: string | undefined): number {
  const n = Number(digits.replace(/,/g, ''))
  return k ? n * 1000 : n
}

/**
 * The salary in the text, as CAD per year, or null. An amount after a pay word
 * ("Salary: ...") or with a period ("/hour", "a year") wins over a bare amount.
 */
export function salaryFromText(text: string): PostedPay | null {
  let fallback: PostedPay | null = null
  for (const m of text.matchAll(MONEY)) {
    const [, cur1, n1, k1, cur2, n2, k2, curAfter, per1, per2] = m
    const currency = `${cur1 ?? ''}${cur2 ?? ''}${curAfter ?? ''}`.toUpperCase()
    const hasCurrency = currency.trim() !== ''
    const before = text.slice(Math.max(0, m.index! - 60), m.index)
    const after = text.slice(m.index! + m[0].length, m.index! + m[0].length + 30)
    const period = (per1 ?? per2 ?? '').toLowerCase()
    const strong = Boolean(period) || PAY_WORD.test(before)
    // A bare number counts only with a currency, a period or a pay word before it.
    if ((!hasCurrency && !strong) || NOT_PAY.test(after)) continue
    if (currency.includes('US')) continue
    // "120-140k": the k on the second number applies to the first.
    let low = amount(n1, k1 ?? (n2 && !k1 && k2 ? k2 : undefined))
    let high = n2 ? amount(n2, k2) : low
    if (high < low) [low, high] = [high, low]
    const hourly = /^(hour|hr|h|hourly)$/.test(period)
    if (hourly) {
      if (low < HOUR_MIN || high > HOUR_MAX) continue
      low = Math.round(low * HOURS_PER_YEAR)
      high = Math.round(high * HOURS_PER_YEAR)
    } else if (low < YEAR_MIN || high > YEAR_MAX) {
      continue
    }
    if (strong) return { salaryMin: low, salaryMax: high }
    fallback ??= { salaryMin: low, salaryMax: high }
  }
  return fallback
}
