import { APPLY_THRESHOLD, scoreJob, WEIGHTS } from './match'
import type { Job, MatchBlocker, MatchResult, Profile } from './types'

// Plain-language "why this score" and "what would raise it" for one job.
// Pure: it returns dictionary keys and values, the UI translates them. It reads
// the scorer's result and re-scores what-if profiles with the same scorer; it
// never changes weights or the apply line.

/** Display-only: under the apply line, scores from here up read as "a stretch". */
export const STRETCH_FLOOR = 40

export type Verdict = 'apply' | 'stretch' | 'skip'

export function verdict(score: number): Verdict {
  return score >= APPLY_THRESHOLD ? 'apply' : score >= STRETCH_FLOOR ? 'stretch' : 'skip'
}

export type Tone = 'good' | 'info' | 'warn'
export type Reason = { key: string; vars?: Record<string, string | number>; tone: Tone }

export function reasons(job: Job, match: MatchResult, profile: Profile): Reason[] {
  const out: Reason[] = []
  const asked = match.matched.length + match.missing.length
  if (asked === 0) out.push({ key: 'why.skills.none', tone: 'info' })
  else {
    const share = match.matched.length / asked
    out.push({ key: 'why.skills', vars: { have: match.matched.length, asked }, tone: share >= 0.6 ? 'good' : share <= 0.25 ? 'warn' : 'info' })
  }

  if (match.location === 'local') out.push({ key: 'why.location.local', tone: 'good' })
  else if (match.location === 'remote') out.push(profile.openToRemote ? { key: 'why.location.remote', tone: 'good' } : { key: 'why.location.remoteOff', tone: 'warn' })
  else out.push({ key: 'why.location.other', tone: 'warn' })

  const fit = match.seniority.fit
  if (fit === 'under') out.push({ key: 'why.level.under', tone: 'warn' })
  else if (fit === 'stretch') out.push({ key: 'why.level.stretch', tone: 'info' })
  else out.push({ key: 'why.level.good', tone: 'good' })
  const req = match.seniority.required
  if (req !== null && req > profile.yearsExperience) out.push({ key: 'why.years', vars: { n: req, mine: profile.yearsExperience }, tone: 'info' })

  const noPay = job.salaryMin === null && job.salaryMax === null
  const pay = match.breakdown.pay
  if (pay >= WEIGHTS.pay) out.push({ key: 'why.pay.good', tone: 'good' })
  else if (noPay) out.push({ key: 'why.pay.unknown', tone: 'info' })
  else if (pay <= 2) out.push({ key: 'why.pay.low', tone: 'warn' })
  else out.push({ key: 'why.pay.partial', tone: 'info' })

  if (match.breakdown.japanese > 0) out.push({ key: 'why.japanese', vars: { n: match.breakdown.japanese }, tone: 'good' })
  return out
}

export type Improvement =
  | { kind: 'skill'; skill: string; gain: number }
  | { kind: 'setting'; setting: 'remote' | 'senior' | 'minSalary'; gain: number; value?: number }

/** Gain in score if the profile changed as given (same scorer). */
function gainWith(job: Job, profile: Profile, base: number, change: Partial<Profile>): number {
  return scoreJob(job, { ...profile, ...change }).score - base
}

/**
 * What would raise the score most: missing skills (each re-scored on its own)
 * and settings that lift a blocker the visitor controls. Blockers about the
 * posting itself (co-op, citizens only, not a development role) are not listed.
 */
export function improvements(job: Job, match: MatchResult, profile: Profile, limit = 3): Improvement[] {
  const out: Improvement[] = []
  for (const skill of match.missing) {
    const gain = gainWith(job, profile, match.score, { skills: [...profile.skills, skill] })
    if (gain > 0) out.push({ kind: 'skill', skill, gain })
  }
  const has = (b: MatchBlocker) => match.blockers.includes(b)
  if (!profile.openToRemote && match.location === 'remote') {
    const gain = gainWith(job, profile, match.score, { openToRemote: true })
    if (gain > 0) out.push({ kind: 'setting', setting: 'remote', gain })
  }
  if (!profile.openToSenior && (has('aboveLevel') || has('yearsGap'))) {
    const gain = gainWith(job, profile, match.score, { openToSenior: true })
    if (gain > 0) out.push({ kind: 'setting', setting: 'senior', gain })
  }
  const top = job.salaryMax ?? job.salaryMin
  if (has('pay') && profile.minSalary && top) {
    const gain = gainWith(job, profile, match.score, { minSalary: top })
    if (gain > 0) out.push({ kind: 'setting', setting: 'minSalary', gain, value: top })
  }
  return out.sort((a, b) => b.gain - a.gain).slice(0, limit)
}

/** Blockers the visitor cannot change from the profile (they are about the posting). */
export function fixedBlockers(match: MatchResult): MatchBlocker[] {
  return match.blockers.filter(
    (b) => b === 'studentRole' || b === 'otherRole' || b === 'citizenship' || (b === 'location' && match.location === 'other'),
  )
}
