import { benchmarkFor } from './salary'
import { expandSkills, extractSkills } from './skills'
import type { Job, JobLevel, MatchFlag, MatchResult, Profile } from './types'

// ============================================================
// Rule-based match score (0-100). Runs in the browser and on the server,
// needs no API key, and is the same in demo and live mode.
//   55 pts  skills: share of the skills the posting names that the profile
//           has (with implied skills, e.g. Next.js -> React)
//   15 pts  location: Metro Vancouver, or remote in Canada
//   15 pts  level: job level (junior / mid / senior, from the title) vs. the
//           profile's years, minus points when the posting asks for more years
//   15 pts  pay: the posted salary vs. the profile's minimum, or else vs. the
//           Job Bank median for the occupation
//   +5      bonus when the posting values Japanese and the profile speaks it
// ============================================================

// Metro Vancouver only: Victoria or Kelowna are in BC but not commutable.
const LOCAL = /vancouver|burnaby|richmond|surrey|coquitlam|new westminster|delta|langley|port moody/i
const REMOTE = /\bremote\b|work from home|wfh|distributed team/i
const HYBRID = /\bhybrid\b/i
const WORK_AUTH = /(eligible|authori[sz]ed|legally entitled) to work in canada|no (visa )?sponsorship|canadian citizen|permanent resident/i
const SENIOR_TITLE = /\b(senior|sr\.?|staff|principal|lead|head of|director)\b/i
const JAPANESE = /\bjapanese\b|日本語/i
const JUNIOR_TITLE = /\b(junior|jr\.?|intern(ship)?|co-?op|student|new grad(uate)?|entry[- ]level|graduate)\b/i

/** Years of experience a posting asks for ("3+ years", "5-7 years"), or null. */
export function requiredYears(text: string): number | null {
  const found: number[] = []
  const re = /(\d{1,2})\s*(?:\+|-\s*\d{1,2}|to\s*\d{1,2})?\s*\+?\s*years?['’]?\s+(?:of\s+)?(?:\w+\s+){0,4}?(?:experience|exp\b)/gi
  for (const m of text.matchAll(re)) {
    const n = Number(m[1])
    if (n > 0 && n <= 20) found.push(n)
  }
  return found.length ? Math.min(...found) : null
}

export function locationFit(job: Pick<Job, 'location' | 'remote' | 'description'>): MatchResult['location'] {
  if (LOCAL.test(job.location)) return 'local'
  if (job.remote || REMOTE.test(job.location)) return 'remote'
  return 'other'
}

/** Level a job title points to. */
export function jobLevel(title: string): JobLevel {
  if (JUNIOR_TITLE.test(title)) return 'junior'
  if (SENIOR_TITLE.test(title)) return 'senior'
  return 'mid'
}

/** Level the profile is at, from years of experience. */
export function profileLevel(years: number): JobLevel {
  return years < 2 ? 'junior' : years < 6 ? 'mid' : 'senior'
}

const RANK: Record<JobLevel, number> = { junior: 0, mid: 1, senior: 2 }

/** Points for level fit (0-15). Under-level roles lose more than a stretch. */
export function levelPoints(job: JobLevel, me: JobLevel, required: number | null, years: number): number {
  const diff = RANK[job] - RANK[me]
  let pts = diff === 0 ? 15 : diff === 1 ? 8 : diff === -1 ? 3 : 0
  if (required !== null && required > years) pts -= Math.min(pts, (required - years) * 3)
  return pts
}

/** Points for pay (0-15). Unknown pay is neutral. */
export function payPoints(job: Pick<Job, 'title' | 'salaryMin' | 'salaryMax'>, minSalary: number | null): number {
  if (job.salaryMin === null && job.salaryMax === null) return 8
  const low = job.salaryMin ?? job.salaryMax!
  const high = job.salaryMax ?? job.salaryMin!
  if (minSalary) return high < minSalary ? 0 : low >= minSalary ? 15 : 8
  const bench = benchmarkFor(job.title)
  if (!bench) return 8
  const mid = (low + high) / 2
  return mid >= bench.median ? 15 : mid >= bench.p25 ? 9 : 2
}

export function scoreJob(job: Job, profile: Profile): MatchResult {
  const text = `${job.title}\n${job.description}`
  const jobSkills = extractSkills(text)
  const have = expandSkills(profile.skills)

  const matched = jobSkills.filter((s) => have.has(s))
  const missing = jobSkills.filter((s) => !have.has(s))
  const bonus = profile.skills.filter((s) => !jobSkills.includes(s)).slice(0, 6)

  // With only a few recognised skills one hit swings the score a lot, so
  // pull small samples toward a neutral 0.6 (a Bayesian-style prior of 2 skills).
  const coverage = (matched.length + 0.6 * 2) / (jobSkills.length + 2)
  const skillPts = Math.round(coverage * 55)
  const loc = locationFit(job)
  const locPts = loc === 'local' ? 15 : loc === 'remote' ? (profile.openToRemote ? 13 : 6) : HYBRID.test(text) ? 5 : 2

  const required = requiredYears(text)
  const level = jobLevel(job.title)
  const myLevel = profileLevel(profile.yearsExperience)
  const lvlPts = levelPoints(level, myLevel, required, profile.yearsExperience)
  const seniorityFit: MatchResult['seniority']['fit'] =
    RANK[level] > RANK[myLevel] || (required !== null && required > profile.yearsExperience)
      ? 'stretch'
      : RANK[level] < RANK[myLevel]
        ? 'under'
        : required !== null || level !== 'mid'
          ? 'good'
          : 'unknown'
  const payPts = payPoints(job, profile.minSalary)

  const flags: MatchFlag[] = []
  if (WORK_AUTH.test(text)) flags.push('workAuth')
  if (seniorityFit === 'stretch') flags.push('senior')
  if (seniorityFit === 'under') flags.push('underLevel')
  if (payPts <= 2) flags.push('lowPay')
  if (JAPANESE.test(text) && profile.languages.some((l) => /japanese/i.test(l))) flags.push('japanese')
  if (jobSkills.length === 0) flags.push('noSkills')

  const japanesePts = flags.includes('japanese') ? 5 : 0
  const score = Math.max(0, Math.min(100, skillPts + locPts + lvlPts + payPts + japanesePts))

  return {
    score,
    matched,
    missing,
    bonus,
    seniority: { required, fit: seniorityFit, level },
    location: loc,
    flags,
    breakdown: { skills: skillPts, location: locPts, level: lvlPts, pay: payPts, japanese: japanesePts },
  }
}

export function scoreBand(score: number): 'high' | 'mid' | 'low' {
  return score >= 75 ? 'high' : score >= 55 ? 'mid' : 'low'
}
