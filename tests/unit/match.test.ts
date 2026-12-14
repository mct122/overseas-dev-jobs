import { describe, expect, it } from 'vitest'
import { jobLevel, levelPoints, locationFit, payPoints, profileLevel, requiredYears, scoreBand, scoreJob } from '@/lib/match'
import { DEFAULT_PROFILE } from '@/lib/profile'
import { DEMO_JOBS } from '@/lib/sources/demo'
import type { Job, Profile } from '@/lib/types'

const job = (over: Partial<Job>): Job => ({
  id: 'x',
  source: 'demo',
  title: 'Developer',
  company: 'Acme',
  location: 'Vancouver, BC',
  remote: false,
  description: '',
  url: 'https://example.com',
  salaryMin: null,
  salaryMax: null,
  salaryPredicted: false,
  contractType: null,
  postedAt: '2026-12-01T00:00:00Z',
  ...over,
})

const profile: Profile = { ...DEFAULT_PROFILE, skills: ['TypeScript', 'React', 'AWS'], yearsExperience: 3, languages: ['Japanese'] }

describe('requiredYears', () => {
  it.each([
    ['3+ years of experience with Java', 3],
    ['5-7 years of professional experience', 5],
    ['at least 2 years experience', 2],
    ['4+ years of DevOps or SRE experience', 4],
    ["2 years' experience in React", 2],
  ])('%s -> %i', (text, n) => {
    expect(requiredYears(text)).toBe(n)
  })

  it('takes the smallest number when several appear', () => {
    expect(requiredYears('6+ years of experience, or 3 years of experience with a degree')).toBe(3)
  })

  it('returns null without a years requirement', () => {
    expect(requiredYears('No prior experience required')).toBeNull()
    expect(requiredYears('We are 10 years old')).toBeNull()
  })
})

describe('locationFit', () => {
  it('treats Metro Vancouver as local and Victoria as elsewhere', () => {
    expect(locationFit(job({ location: 'Burnaby, BC' }))).toBe('local')
    expect(locationFit(job({ location: 'Victoria, BC' }))).toBe('other')
    expect(locationFit(job({ location: 'Toronto, ON', remote: true }))).toBe('remote')
    expect(locationFit(job({ location: 'Remote in Canada' }))).toBe('remote')
  })
})

describe('scoreJob', () => {
  it('scores a strong local match above a weak remote one', () => {
    const strong = scoreJob(job({ description: 'TypeScript, React and AWS. 2+ years of experience.' }), profile)
    const weak = scoreJob(job({ location: 'Toronto, ON', description: 'Go, Kubernetes, Terraform, GCP. 6+ years of experience.' }), profile)
    expect(strong.score).toBeGreaterThan(80)
    expect(weak.score).toBeLessThan(35)
    expect(strong.matched).toEqual(['TypeScript', 'React', 'AWS'])
    expect(weak.missing).toEqual(['Go', 'GCP', 'Kubernetes', 'Terraform'])
  })

  it('counts implied skills as matched', () => {
    const m = scoreJob(job({ description: 'JavaScript and React' }), { ...profile, skills: ['Next.js', 'TypeScript'] })
    expect(m.missing).toEqual([])
  })

  it('stays within 0-100 and in a sensible band', () => {
    for (const j of DEMO_JOBS) {
      const m = scoreJob(j, DEFAULT_PROFILE)
      expect(m.score).toBeGreaterThanOrEqual(0)
      expect(m.score).toBeLessThanOrEqual(100)
    }
  })

  it('flags work authorization, seniority and Japanese', () => {
    const m = scoreJob(
      job({ title: 'Senior Developer', description: 'Must be eligible to work in Canada. Japanese is an asset. React.' }),
      profile,
    )
    expect(m.flags).toEqual(expect.arrayContaining(['workAuth', 'senior', 'japanese']))
  })

  it('does not flag Japanese for a profile without it', () => {
    const m = scoreJob(job({ description: 'Japanese speaker wanted' }), { ...profile, languages: [] })
    expect(m.flags).not.toContain('japanese')
  })

  it('marks postings with no known skills', () => {
    expect(scoreJob(job({ description: 'Friendly team, great coffee.' }), profile).flags).toContain('noSkills')
  })

  it('ranks the demo jobs the way a reader would expect for the resume profile', () => {
    const score = (id: string) => scoreJob(DEMO_JOBS.find((j) => j.id === id)!, DEFAULT_PROFILE).score
    // AI forward-deployed role beats the senior Go role and the iOS role.
    expect(score('demo-01')).toBeGreaterThan(score('demo-05'))
    expect(score('demo-01')).toBeGreaterThan(score('demo-12'))
    expect(score('demo-05')).toBeLessThan(40)
  })

  it('uses less remote credit when the profile is not open to remote', () => {
    const j = job({ location: 'Remote in Canada', remote: true, description: 'React' })
    expect(scoreJob(j, { ...profile, openToRemote: false }).score).toBeLessThan(scoreJob(j, profile).score)
  })
})

describe('level and pay', () => {
  it('reads the level from the title', () => {
    expect(jobLevel('Junior Software Developer (Co-op, 8 months)')).toBe('junior')
    expect(jobLevel('Software Engineering Intern')).toBe('junior')
    expect(jobLevel('Staff Engineer')).toBe('senior')
    expect(jobLevel('Full-Stack Developer')).toBe('mid')
    expect(profileLevel(1)).toBe('junior')
    expect(profileLevel(3)).toBe('mid')
    expect(profileLevel(8)).toBe('senior')
  })

  it('takes points off for roles below and above the profile level, and for missing years', () => {
    expect(levelPoints('mid', 'mid', null, 3)).toBe(15)
    expect(levelPoints('senior', 'mid', null, 3)).toBe(8)
    expect(levelPoints('junior', 'mid', null, 3)).toBe(3)
    expect(levelPoints('senior', 'junior', null, 1)).toBe(0)
    expect(levelPoints('mid', 'mid', 5, 3)).toBe(9)
    expect(levelPoints('senior', 'mid', 8, 3)).toBe(0)
  })

  it('compares pay with the profile minimum, else with the market median', () => {
    const j = (min: number | null, max: number | null) => ({ title: 'Software Developer', salaryMin: min, salaryMax: max })
    expect(payPoints(j(null, null), null)).toBe(8)
    expect(payPoints(j(100_000, 120_000), 90_000)).toBe(15)
    expect(payPoints(j(80_000, 100_000), 90_000)).toBe(8)
    expect(payPoints(j(60_000, 70_000), 90_000)).toBe(0)
    expect(payPoints(j(120_000, 140_000), null)).toBe(15)
    expect(payPoints(j(45_000, 52_000), null)).toBe(2)
    expect(payPoints({ title: 'Software Developer', salaryMin: null, salaryMax: 130_000 }, null)).toBe(15)
  })

  it('separates a co-op role from a role at the profile level by more than 15 points', () => {
    const score = (id: string) => scoreJob(DEMO_JOBS.find((x) => x.id === id)!, DEFAULT_PROFILE)
    const coop = score('demo-04')
    expect(score('demo-01').score - coop.score).toBeGreaterThan(15)
    expect(coop.flags).toEqual(expect.arrayContaining(['underLevel', 'lowPay']))
    expect(coop.seniority.fit).toBe('under')
  })

  it('adds the parts up to the score', () => {
    for (const j of DEMO_JOBS) {
      const m = scoreJob(j, DEFAULT_PROFILE)
      const b = m.breakdown
      expect(Math.min(100, b.skills + b.location + b.level + b.pay + b.japanese)).toBe(m.score)
    }
  })
})

describe('scoreBand', () => {
  it('splits at 75 and 55', () => {
    expect(scoreBand(75)).toBe('high')
    expect(scoreBand(74)).toBe('mid')
    expect(scoreBand(54)).toBe('low')
  })
})
