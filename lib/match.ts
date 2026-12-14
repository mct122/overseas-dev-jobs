import { expandSkills, extractSkills } from './skills'
import type { Job, MatchFlag, MatchResult, Profile } from './types'

// ============================================================
// Rule-based match score (0-100). Runs in the browser and on the server,
// needs no API key, and is the same in demo and live mode.
//   70 pts  skill coverage: share of the skills the posting names that the
//           profile has (with implied skills, e.g. Next.js -> React)
//   15 pts  location: Vancouver area or remote in Canada
//   15 pts  seniority: required years of experience vs. the profile
// ============================================================

// Metro Vancouver only: Victoria or Kelowna are in BC but not commutable.
const LOCAL = /vancouver|burnaby|richmond|surrey|coquitlam|new westminster|delta|langley|port moody/i
const REMOTE = /\bremote\b|work from home|wfh|distributed team/i
const HYBRID = /\bhybrid\b/i
const WORK_AUTH = /(eligible|authori[sz]ed|legally entitled) to work in canada|no (visa )?sponsorship|canadian citizen|permanent resident/i
const SENIOR_TITLE = /\b(senior|sr\.?|staff|principal|lead|head of|director)\b/i
const JAPANESE = /\bjapanese\b|日本語/i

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
  const loc = locationFit(job)
  const locPts = loc === 'local' ? 15 : loc === 'remote' ? (profile.openToRemote ? 13 : 6) : HYBRID.test(text) ? 5 : 2

  const required = requiredYears(text)
  const titleSenior = SENIOR_TITLE.test(job.title)
  let seniorityFit: MatchResult['seniority']['fit'] = 'unknown'
  let senPts = 10
  if (required !== null) {
    const gap = required - profile.yearsExperience
    seniorityFit = gap <= 0 ? 'good' : 'stretch'
    senPts = gap <= 0 ? 15 : gap <= 2 ? 8 : 2
  } else if (titleSenior) {
    seniorityFit = 'stretch'
    senPts = 6
  }

  const flags: MatchFlag[] = []
  if (WORK_AUTH.test(text)) flags.push('workAuth')
  if (titleSenior || seniorityFit === 'stretch') flags.push('senior')
  if (JAPANESE.test(text) && profile.languages.some((l) => /japanese/i.test(l))) flags.push('japanese')
  if (jobSkills.length === 0) flags.push('noSkills')

  let score = Math.round(coverage * 70 + locPts + senPts)
  if (flags.includes('japanese')) score += 5
  score = Math.max(0, Math.min(100, score))

  return {
    score,
    matched,
    missing,
    bonus,
    seniority: { required, fit: seniorityFit },
    location: loc,
    flags,
  }
}

export function scoreBand(score: number): 'high' | 'mid' | 'low' {
  return score >= 75 ? 'high' : score >= 55 ? 'mid' : 'low'
}
