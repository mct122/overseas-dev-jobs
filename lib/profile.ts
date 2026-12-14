import { findSkill } from './skills'
import type { Profile } from './types'

/**
 * Default profile: skills and years from the Canada resume. Visitors can edit it in the Profile page; edits
 * stay in their own browser (localStorage).
 */
export const DEFAULT_PROFILE: Profile = {
  headline: 'Full-Stack Developer & Technical Project Manager',
  location: 'Vancouver, BC',
  yearsExperience: 3,
  skills: [
    'Java', 'TypeScript', 'JavaScript', 'Python', 'SQL', 'Shell',
    'Spring', 'React', 'Next.js', 'Node.js',
    'AWS', 'Linux', 'Git',
    'PostgreSQL', 'SOAP', 'EDI',
    'Claude', 'AWS Bedrock', 'LLMs',
    'Testing', 'Code review', 'Project management', 'Client-facing', 'Mentoring',
  ],
  languages: ['Japanese'],
  openToRemote: true,
  // Not from the resume: the Canada-wide lower quartile for software developers
  // (NOC 21232) in the bundled Job Bank data, used as a market floor.
  minSalary: 80_000,
  citizenOrPR: false,
  // From the owner's labels on 20 real postings (docs/eval): senior IC and
  // engineering-manager roles in AI and full-stack work were "apply".
  openToSenior: true,
}

export const PROFILE_KEY = 'odj.profile'

function parseSalary(v: unknown): number | null {
  const n = Number(v)
  return v === null || v === undefined || v === '' || !Number.isFinite(n) || n <= 0 ? null : Math.min(500_000, Math.round(n))
}

/** The minimum salary typed in a field: empty or not positive means none; capped at 500,000. */
export function minSalaryFromInput(value: string): number | null {
  const n = Number(value)
  return value.trim() === '' || !(n > 0) ? null : Math.min(500_000, Math.round(n))
}

/** Accept only well-formed profiles from storage; fall back to the default. */
export function parseProfile(raw: string | null): Profile {
  if (!raw) return DEFAULT_PROFILE
  try {
    const p = JSON.parse(raw) as Partial<Profile>
    const skills = Array.isArray(p.skills)
      ? [...new Set(p.skills.filter((s): s is string => typeof s === 'string' && !!findSkill(s)).map((s) => findSkill(s)!.name))]
      : DEFAULT_PROFILE.skills
    const years = Number(p.yearsExperience)
    return {
      headline: typeof p.headline === 'string' ? p.headline.slice(0, 120) : DEFAULT_PROFILE.headline,
      location: typeof p.location === 'string' ? p.location.slice(0, 80) : DEFAULT_PROFILE.location,
      yearsExperience: Number.isFinite(years) ? Math.max(0, Math.min(40, Math.round(years))) : DEFAULT_PROFILE.yearsExperience,
      skills,
      languages: Array.isArray(p.languages) ? p.languages.filter((l): l is string => typeof l === 'string').slice(0, 10) : DEFAULT_PROFILE.languages,
      openToRemote: typeof p.openToRemote === 'boolean' ? p.openToRemote : DEFAULT_PROFILE.openToRemote,
      minSalary: 'minSalary' in p ? parseSalary(p.minSalary) : DEFAULT_PROFILE.minSalary,
      citizenOrPR: typeof p.citizenOrPR === 'boolean' ? p.citizenOrPR : DEFAULT_PROFILE.citizenOrPR,
      openToSenior: typeof p.openToSenior === 'boolean' ? p.openToSenior : DEFAULT_PROFILE.openToSenior,
    }
  } catch {
    return DEFAULT_PROFILE
  }
}
