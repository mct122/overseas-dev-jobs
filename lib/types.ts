/** Where a posting came from. Company boards are free public APIs (Greenhouse, Lever, Ashby). */
export type JobSource = 'adzuna' | 'greenhouse' | 'lever' | 'ashby' | 'manual' | 'demo'
export const JOB_SOURCES: JobSource[] = ['adzuna', 'greenhouse', 'lever', 'ashby', 'manual', 'demo']

/** A job posting, normalised from any source. */
export type Job = {
  id: string
  source: JobSource
  title: string
  company: string
  location: string
  /** True when the posting says the role can be done remotely. */
  remote: boolean
  description: string
  url: string
  /** Annual salary in CAD, when the posting gives one. */
  salaryMin: number | null
  salaryMax: number | null
  /** True when Adzuna estimated the salary instead of reading it from the ad. */
  salaryPredicted: boolean
  contractType: string | null
  postedAt: string
  /** Short summaries written in advance for demo jobs only. */
  summary?: { en: string; ja: string }
}

export type Profile = {
  headline: string
  location: string
  /** Years of hands-on software development experience. */
  yearsExperience: number
  /** Canonical skill names from lib/skills.ts. */
  skills: string[]
  /** Spoken languages, e.g. "Japanese". */
  languages: string[]
  openToRemote: boolean
  /** Lowest annual salary (CAD) worth applying for; null = compare with the market instead. */
  minSalary: number | null
  /** Canadian citizen or permanent resident: roles limited to them are open. */
  citizenOrPR: boolean
  /** Senior titles and asks for more years are a stretch, not a blocker (staff, principal and above still are). */
  openToSenior: boolean
}

export type MatchResult = {
  score: number
  matched: string[]
  missing: string[]
  /** Skills the profile has that the job does not ask for (shown as extra value). */
  bonus: string[]
  seniority: { required: number | null; fit: 'good' | 'stretch' | 'under' | 'unknown'; level: JobLevel }
  location: 'local' | 'remote' | 'other'
  flags: MatchFlag[]
  /** Reasons not to apply; each one takes BLOCKER_PENALTY points off. */
  blockers: MatchBlocker[]
  /**
   * Points per part, so the score can be explained. `penalty` is negative (blockers);
   * `roleCap` is the extra cut (0 or negative) from capping a non-development role at ROLE_GATE_CAP.
   */
  breakdown: { skills: number; location: number; level: number; pay: number; japanese: number; penalty: number; roleCap: number }
}

export type JobLevel = 'junior' | 'mid' | 'senior'

/** Hard mismatches with the profile. */
export type MatchBlocker = 'aboveLevel' | 'yearsGap' | 'studentRole' | 'location' | 'pay' | 'citizenship' | 'fewSkills' | 'otherRole'
export const MATCH_BLOCKERS: MatchBlocker[] = ['aboveLevel', 'yearsGap', 'studentRole', 'location', 'pay', 'citizenship', 'fewSkills', 'otherRole']

export type MatchFlag = 'workAuth' | 'senior' | 'underLevel' | 'lowPay' | 'japanese' | 'noSkills'

export type TrackerStatus = 'saved' | 'applied' | 'interview' | 'offer' | 'rejected'

export type TrackerEntry = {
  job: Pick<Job, 'id' | 'title' | 'company' | 'location' | 'url' | 'source'>
  status: TrackerStatus
  score: number | null
  note: string
  updatedAt: string
  history: { status: TrackerStatus; at: string }[]
}
