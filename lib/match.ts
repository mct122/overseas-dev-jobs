import { benchmarkFor, benchmarkReliable } from './salary'
import { expandSkills, extractSkills } from './skills'
import type { Job, JobLevel, MatchBlocker, MatchFlag, MatchResult, Profile } from './types'

// ============================================================
// Rule-based match score (0-100). Runs in the browser and on the server,
// needs no API key, and is the same in demo and live mode.
//
// 1. Fit points (WEIGHTS), capped at 100:
//   55 pts  skills: share of the skills the posting names that the profile
//           has (with implied skills, e.g. Next.js -> React)
//   15 pts  location: Metro Vancouver, or remote in Canada
//   15 pts  level: job level (from the title) vs. the profile's years, minus
//           3 points per year the posting asks beyond the profile
//   15 pts  pay: the posted salary vs. the profile's minimum, or else vs. the
//           Job Bank range for the occupation (only when that range is reliable)
//   +5      when the posting values Japanese and the profile speaks it
// 2. Blockers: each one takes BLOCKER_PENALTY points off. A single blocker
//    is enough to drop a perfect 100 below APPLY_THRESHOLD. One of them is a
//    weak skill match: 3+ recognised skills asked and at most a quarter held.
// 3. Role gate: a title outside software development (analyst, product
//    manager, payroll...) is the "not a development role" blocker and the score
//    is also capped at ROLE_GATE_CAP, so such a posting can never rank above a
//    developer posting that scores more than the cap.
// ============================================================

export const WEIGHTS = { skills: 55, location: 15, level: 15, pay: 15, japanese: 5 } as const
export const BLOCKER_PENALTY = 40
/** Score at or above which a posting is worth applying to. */
export const APPLY_THRESHOLD = 65
/** Highest score a posting outside software development can get (the role gate). */
export const ROLE_GATE_CAP = 20
/** Few required skills: the posting names at least this many recognised skills... */
export const FEW_SKILLS_MIN_ASKED = 3
/** ...and the profile holds at most this share of them. */
export const FEW_SKILLS_MAX_SHARE = 0.25

// Metro Vancouver only: Victoria or Kelowna are in BC but not commutable.
const LOCAL = /vancouver|burnaby|richmond|surrey|coquitlam|new westminster|delta|langley|port moody/i
const REMOTE = /\bremote\b|work from home|wfh|distributed team/i
// Remote roles limited to another country are not reachable from Canada.
const ABROAD = /\b(usa?|u\.s\.a?\.?|united states|uk|united kingdom|europe|emea|apac)\b/i
const HYBRID = /\bhybrid\b/i
const WORK_AUTH = /(eligible|authori[sz]ed|legally entitled) to work in canada|no (visa )?sponsorship|canadian citizen|permanent resident/i
const CITIZEN_ONLY =
  /\b(must|required to|need to) (be|hold) (a )?canadian citizen|citizens? or permanent residents? only|only (open to )?(canadian )?citizens/i
const CLEARANCE = /(secret|top secret|enhanced reliability) (security )?clearance|security clearance (is )?required/i
// "Citizen, PR or a valid work permit": a permit is accepted, so the line is not citizens-only.
const PERMIT_ALTERNATIVE = /work permit|(eligible|authori[sz]ed|legally entitled) to work in canada/i

/** True when the text limits the role to citizens / PRs (R6) or needs a security clearance. */
function citizenOnly(text: string): boolean {
  if (CLEARANCE.test(text)) return true
  return text.split(/(?<=[.!?;])\s+|\n+/).some((s) => CITIZEN_ONLY.test(s) && !PERMIT_ALTERNATIVE.test(s))
}
const SENIOR_TITLE = /\b(senior|sr\.?|staff|principal|lead|head of|director)\b/i
const JAPANESE = /\bjapanese\b|日本語/i
const JUNIOR_TITLE = /\b(junior|jr\.?|intern(ship)?|co-?op|student|new grad(uate)?|entry[- ]level|graduate)\b/i
const STUDENT_TITLE = /\b(intern(ship)?|co-?op|student)\b/i
// Above senior: still a blocker when the profile is open to senior roles.
const STAFF_TITLE = /\b(staff|principal|head of|director|vp|vice president)\b/i
// Titles that are not software-building roles (analysis, finance, QA/QC, product,
// security and compliance, people, sales and marketing, design).
const OTHER_ROLE_TITLE =
  /\b(analysts?|analytics|data scientist|scientist|accounting|accountant|payroll|bookkeep\w*|controller|finance specialist|qa|qc|quality|tester|product manager|product owner|security|compliance|recruit\w*|talent|hr|people partner|sales (rep|representative|executive|manager)|account executive|marketing|designer|copywriter|support specialist)\b/i

// Titles that can name either kind of work: "Data Scientist" can mean notebooks
// and stakeholder decks, or production pipelines under another name.
const HYBRID_ROLE_TITLE = /\b(data scientist|scientist|analytics)\b/gi
const isHybrid = (title: string) => title.search(HYBRID_ROLE_TITLE) !== -1
// A building job named in the title ("Senior Backend Engineer - Databases - Analytics"):
// the hybrid word then only names the team or domain, so the title alone says development.
const DEV_ROLE_TITLE =
  /\b((software|backend|back-end|frontend|front-end|full[- ]?stack|platform|infrastructure|devops|site reliability|mobile|ios|android|web|data|machine learning|ml|cloud|systems?) (engineer|developer)s?)\b/i
// Duty words in the posting body, counted to break the tie for a hybrid title.
const BUILD_DUTY =
  /\b(production|deploy(s|ed|ing|ment)?|ship(s|ped|ping)?|maintain(s|ed|ing)?|on-?call|ci\/cd|microservices?|backend services?|apis?|data pipelines?|pipelines?|infrastructure)\b/gi
const ANALYSIS_DUTY =
  /\b(experiments?|experimentation|a\/b tests?|reports?|reporting|dashboards?|insights?|stakeholders?|presentations?|findings|notebooks?|ad[- ]hoc|hypothes[ie]s)\b/gi
/** How many build duties a hybrid title's body must name, at least, to count as development. */
export const HYBRID_MIN_BUILD_DUTIES = 2

const count = (re: RegExp, text: string) => (text.match(re) ?? []).length

/**
 * Role family: 'other' for analysis, finance, QA/QC, product, security, people,
 * sales, marketing and design titles. A hybrid title (data scientist, scientist,
 * analytics) is only a vote, not a veto: when the posting body names at least
 * HYBRID_MIN_BUILD_DUTIES build duties (production, deploying, pipelines, APIs...)
 * and more of them than analysis duties (experiments, reports, dashboards...),
 * the role counts as development. A title that also names a building job
 * ("Backend Engineer - Analytics", "Data Engineer, Analytics") is development
 * without a body vote.
 */
export function roleFamily(title: string, description = ''): 'dev' | 'other' {
  if (!OTHER_ROLE_TITLE.test(title)) return 'dev'
  const hybridOnly = isHybrid(title) && !OTHER_ROLE_TITLE.test(title.replace(HYBRID_ROLE_TITLE, ' '))
  if (!hybridOnly) return 'other'
  if (DEV_ROLE_TITLE.test(title)) return 'dev'
  const build = count(BUILD_DUTY, description)
  return build >= HYBRID_MIN_BUILD_DUTIES && build > count(ANALYSIS_DUTY, description) ? 'dev' : 'other'
}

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
  if (ABROAD.test(job.location) && !/canada/i.test(job.location)) return 'other'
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

/** Posted range as [low, high], or null without a salary. */
function payRange(job: Pick<Job, 'salaryMin' | 'salaryMax'>): [number, number] | null {
  if (job.salaryMin === null && job.salaryMax === null) return null
  return [job.salaryMin ?? job.salaryMax!, job.salaryMax ?? job.salaryMin!]
}

/** Points for pay (0-15). Unknown pay, or a market range from too few ads, is neutral. */
export function payPoints(job: Pick<Job, 'title' | 'salaryMin' | 'salaryMax'>, minSalary: number | null): number {
  const range = payRange(job)
  if (!range) return 8
  const [low, high] = range
  if (minSalary) return high < minSalary ? 0 : low >= minSalary ? 15 : 8
  const bench = benchmarkFor(job.title)
  if (!bench || !benchmarkReliable(bench)) return 8
  const mid = (low + high) / 2
  return mid >= bench.median ? 15 : mid >= bench.p25 ? 9 : 2
}

/** True when even the top of the posted range is under the profile's minimum (or the reliable market p25). */
export function payBelowFloor(job: Pick<Job, 'title' | 'salaryMin' | 'salaryMax'>, minSalary: number | null): boolean {
  const range = payRange(job)
  if (!range) return false
  if (minSalary) return range[1] < minSalary
  const bench = benchmarkFor(job.title)
  return !!bench && benchmarkReliable(bench) && range[1] < bench.p25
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
  const skillPts = Math.round(coverage * WEIGHTS.skills)
  const loc = locationFit(job)
  const hybrid = HYBRID.test(text)
  const locPts = loc === 'local' ? 15 : loc === 'remote' ? (profile.openToRemote ? 13 : 6) : hybrid ? 5 : 2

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

  const blockers: MatchBlocker[] = []
  if (RANK[level] > RANK[myLevel] && (!profile.openToSenior || STAFF_TITLE.test(job.title))) blockers.push('aboveLevel')
  if (required !== null && required >= profile.yearsExperience + 2 && !profile.openToSenior) blockers.push('yearsGap')
  if (STUDENT_TITLE.test(job.title) && profile.yearsExperience >= 2) blockers.push('studentRole')
  if (loc === 'other' || (loc === 'remote' && !profile.openToRemote)) blockers.push('location')
  if (payBelowFloor(job, profile.minSalary)) blockers.push('pay')
  if (citizenOnly(text) && !profile.citizenOrPR) blockers.push('citizenship')
  if (roleFamily(job.title, job.description) === 'other') blockers.push('otherRole')
  if (jobSkills.length >= FEW_SKILLS_MIN_ASKED && matched.length / jobSkills.length <= FEW_SKILLS_MAX_SHARE) blockers.push('fewSkills')

  const japanesePts = flags.includes('japanese') ? WEIGHTS.japanese : 0
  const fit = Math.min(100, skillPts + locPts + lvlPts + payPts + japanesePts)
  const penalty = blockers.length * BLOCKER_PENALTY
  const penalised = Math.max(0, fit - penalty)
  const score = blockers.includes('otherRole') ? Math.min(penalised, ROLE_GATE_CAP) : penalised

  return {
    score,
    matched,
    missing,
    bonus,
    seniority: { required, fit: seniorityFit, level },
    location: loc,
    flags,
    blockers,
    breakdown: { skills: skillPts, location: locPts, level: lvlPts, pay: payPts, japanese: japanesePts, penalty: -penalty, roleCap: score - penalised },
  }
}

export function scoreBand(score: number): 'high' | 'mid' | 'low' {
  return score >= 75 ? 'high' : score >= 55 ? 'mid' : 'low'
}
