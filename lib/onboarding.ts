import { DEFAULT_PROFILE } from './profile'
import type { Profile } from './types'

// First-visit guide: shown once, until it is finished or skipped. It can be
// opened again from the Jobs page ("How the score works").

export const ONBOARDING_KEY = 'odj.onboarding'
export const ONBOARDING_STEPS = 3

export type Onboarding = { done: boolean }

export function parseOnboarding(raw: string | null): Onboarding {
  if (!raw) return { done: false }
  try {
    const data = JSON.parse(raw)
    return { done: data?.done === true }
  } catch {
    return { done: false }
  }
}

/** Next step index, or null after the last step. */
export function nextStep(step: number): number | null {
  return step + 1 < ONBOARDING_STEPS ? step + 1 : null
}

export function prevStep(step: number): number {
  return Math.max(0, step - 1)
}

/** Which profile scores the jobs: the visitor's own, or the bundled sample (a switch on Jobs). */
export type ScoreFor = 'me' | 'sample'
export const SCORE_FOR_KEY = 'odj.scoreFor'

export function parseScoreFor(raw: string | null): ScoreFor {
  try {
    return JSON.parse(raw ?? 'null') === 'sample' ? 'sample' : 'me'
  } catch {
    return 'me'
  }
}

/** The profile jobs are scored with: the visitor's own unless they have none or chose the sample. */
export function activeProfile(own: Profile, scoreFor: ScoreFor): Profile {
  return scoreFor === 'sample' || isSampleProfile(own) ? DEFAULT_PROFILE : own
}

/** True while the profile is still the bundled sample (the scores are then the sample's, not the visitor's). */
export function isSampleProfile(profile: Profile): boolean {
  const sameSkills =
    profile.skills.length === DEFAULT_PROFILE.skills.length && DEFAULT_PROFILE.skills.every((s) => profile.skills.includes(s))
  return (
    sameSkills &&
    profile.yearsExperience === DEFAULT_PROFILE.yearsExperience &&
    profile.minSalary === DEFAULT_PROFILE.minSalary &&
    profile.openToRemote === DEFAULT_PROFILE.openToRemote &&
    profile.openToSenior === DEFAULT_PROFILE.openToSenior &&
    profile.citizenOrPR === DEFAULT_PROFILE.citizenOrPR
  )
}
