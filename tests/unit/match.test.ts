import { describe, expect, it } from 'vitest'
import { APPLY_THRESHOLD, BLOCKER_PENALTY, FEW_SKILLS_MAX_SHARE, FEW_SKILLS_MIN_ASKED, jobLevel, levelPoints, locationFit, payBelowFloor, payPoints, profileLevel, requiredYears, ROLE_GATE_CAP, roleFamily, scoreBand, scoreJob, WEIGHTS } from '@/lib/match'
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
    // DevOps (NOC 21222) has 30+ BC ads, so the market range is used.
    const d = (min: number | null, max: number | null) => ({ title: 'DevOps Engineer', salaryMin: min, salaryMax: max })
    expect(payPoints(d(120_000, 140_000), null)).toBe(15)
    expect(payPoints(d(70_000, 80_000), null)).toBe(9)
    expect(payPoints(d(45_000, 52_000), null)).toBe(2)
    expect(payPoints({ title: 'DevOps Engineer', salaryMin: null, salaryMax: 130_000 }, null)).toBe(15)
    // Software developers in BC (NOC 21232) have fewer than 30 ads: reference only, so neutral.
    expect(payPoints(j(45_000, 52_000), null)).toBe(8)
  })

  it('finds pay under the floor from the minimum, or from a reliable market range', () => {
    expect(payBelowFloor({ title: 'Developer', salaryMin: 60_000, salaryMax: 70_000 }, 80_000)).toBe(true)
    expect(payBelowFloor({ title: 'Developer', salaryMin: 60_000, salaryMax: 90_000 }, 80_000)).toBe(false)
    expect(payBelowFloor({ title: 'Developer', salaryMin: null, salaryMax: null }, 80_000)).toBe(false)
    expect(payBelowFloor({ title: 'DevOps Engineer', salaryMin: 40_000, salaryMax: 50_000 }, null)).toBe(true)
    expect(payBelowFloor({ title: 'Software Developer', salaryMin: 40_000, salaryMax: 50_000 }, null)).toBe(false)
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
      expect(Math.max(0, Math.min(100, b.skills + b.location + b.level + b.pay + b.japanese) + b.penalty) + b.roleCap).toBe(m.score)
      expect(b.penalty).toBe(-BLOCKER_PENALTY * m.blockers.length)
      expect(b.roleCap).toBeLessThanOrEqual(0)
    }
  })
})

describe('blockers', () => {
  const base = job({ title: 'Full-Stack Developer', description: 'TypeScript, React and AWS. 2+ years of experience.', salaryMin: 100_000, salaryMax: 120_000 })
  const perfect = scoreJob(base, profile)

  it('a perfect match has no blockers and clears the apply line', () => {
    expect(perfect.blockers).toEqual([])
    expect(perfect.score).toBeGreaterThanOrEqual(APPLY_THRESHOLD)
  })

  it.each([
    ['aboveLevel', { title: 'Senior Full-Stack Developer' }],
    ['aboveLevel', { title: 'Staff Engineer' }],
    ['yearsGap', { description: 'TypeScript, React and AWS. 5+ years of experience.' }],
    ['studentRole', { title: 'Software Developer Co-op' }],
    ['location', { location: 'Toronto, ON' }],
    ['location', { location: 'Remote (United States)', remote: true }],
    ['pay', { salaryMin: 60_000, salaryMax: 70_000 }],
    ['citizenship', { description: 'TypeScript, React and AWS. Must be a Canadian citizen. 2+ years of experience.' }],
    ['citizenship', { description: 'TypeScript, React and AWS. Secret security clearance required.' }],
    ['fewSkills', { description: 'C#, .NET, Azure and React. 2+ years of experience.' }],
    ['otherRole', { title: 'Data Analyst' }],
    ['otherRole', { title: 'Senior Product Manager' }],
    ['otherRole', { title: 'Payroll & Accounting Specialist (AI First)' }],
    ['otherRole', { title: 'QA for QC Specialist' }],
    ['otherRole', { title: 'Senior Security Developer, Cloud Security' }],
  ] as const)('%s drops an otherwise strong match below the apply line', (blocker, over) => {
    const m = scoreJob({ ...base, ...over }, { ...profile, minSalary: 80_000, openToSenior: false })
    expect(m.blockers).toContain(blocker)
    expect(m.score).toBeLessThan(APPLY_THRESHOLD)
  })

  it('open to senior: senior titles and extra years are a stretch, staff and above still block', () => {
    const open = { ...profile, openToSenior: true }
    const senior = scoreJob({ ...base, title: 'Senior Full Stack Engineer', description: 'TypeScript, React and AWS. 7+ years of experience.' }, open)
    expect(senior.blockers).toEqual([])
    expect(senior.breakdown.level).toBe(0) // still loses the level points
    expect(scoreJob({ ...base, title: 'Staff Engineer' }, open).blockers).toContain('aboveLevel')
    expect(scoreJob({ ...base, title: 'Director of Engineering' }, open).blockers).toContain('aboveLevel')
  })

  it('software roles are not caught by the other-role list', () => {
    for (const title of ['Full-Stack Developer', 'Technical Project Manager, AI Products', 'AI Solutions Engineer (Pre-sales)', 'Data Engineer', 'Solutions Consultant', 'Engineering Manager, AI Engineering']) {
      expect(scoreJob({ ...base, title }, profile).blockers, title).not.toContain('otherRole')
    }
  })

  describe('role gate', () => {
    const strong = { ...base, location: 'Vancouver, BC', description: 'TypeScript, React, AWS, SQL and Python. 2+ years of experience.' }

    it('caps a non-development role at ROLE_GATE_CAP and records the cut', () => {
      const m = scoreJob({ ...strong, title: 'Data Analyst, Revenue & Margin' }, profile)
      expect(m.blockers).toContain('otherRole')
      expect(m.score).toBe(ROLE_GATE_CAP)
      const fit = Math.min(100, m.breakdown.skills + m.breakdown.location + m.breakdown.level + m.breakdown.pay + m.breakdown.japanese)
      expect(fit - BLOCKER_PENALTY).toBeGreaterThan(ROLE_GATE_CAP) // the penalty alone would leave it higher
      expect(m.breakdown.roleCap).toBe(ROLE_GATE_CAP - (fit - BLOCKER_PENALTY))
    })

    it('leaves a lower score and developer roles alone', () => {
      const low = scoreJob({ ...strong, title: 'Data Analyst', location: 'Toronto, ON' }, profile)
      expect(low.score).toBeLessThan(ROLE_GATE_CAP)
      expect(low.breakdown.roleCap).toBe(0)
      expect(scoreJob(strong, profile).breakdown.roleCap).toBe(0)
    })

    it('a non-development role can never rank above a developer role scoring over the cap', () => {
      // The case readers found in the README: a Data Analyst at 44 above an apply at 43.
      const dev = scoreJob({ ...strong, title: 'Senior Full Stack Engineer', description: 'TypeScript, React, Go, Kotlin and Terraform. 7+ years of experience.' }, profile)
      expect(dev.score).toBeGreaterThan(ROLE_GATE_CAP)
      for (const title of ['Data Analyst', 'Senior Product Manager', 'Payroll & Accounting Specialist', 'Marketing Designer', 'QA Specialist']) {
        expect(scoreJob({ ...strong, title }, profile).score, title).toBeLessThan(dev.score)
      }
    })

    it('reads the role family from the title', () => {
      expect(roleFamily('Data Analyst')).toBe('other')
      expect(roleFamily('Technical Product Manager')).toBe('other')
      expect(roleFamily('Full-Stack Developer')).toBe('dev')
      expect(roleFamily('Engineering Manager, AI Engineering')).toBe('dev')
      expect(ROLE_GATE_CAP).toBeLessThan(APPLY_THRESHOLD - BLOCKER_PENALTY)
    })

    it('a hybrid title is a vote, not a veto: the duties in the body break the tie', () => {
      const build = 'You will ship and maintain production ML services, deploy models behind APIs and own the data pipelines.'
      const analysis = 'You will run experiments, build dashboards and present insights and findings to stakeholders.'
      expect(roleFamily('Senior Data Scientist', build)).toBe('dev')
      expect(roleFamily('Machine Learning Scientist', build)).toBe('dev')
      expect(roleFamily('Analytics Engineer', build)).toBe('dev')
      expect(roleFamily('Senior Data Scientist', analysis)).toBe('other')
      expect(roleFamily('Senior Data Scientist')).toBe('other') // no body: the title decides
      expect(roleFamily('Data Scientist', 'Deploy models to production.')).toBe('dev')
      expect(roleFamily('Data Scientist', 'Deploy models to production and report on experiments, dashboards and insights.')).toBe('other')
      expect(roleFamily('Data Scientist', 'Work in production.')).toBe('other') // fewer than HYBRID_MIN_BUILD_DUTIES
    })

    it('a hybrid word beside a building job in the title only names the team', () => {
      // Known gap from the 12-16 review: this title used to be capped as non-development.
      expect(roleFamily('Senior Backend Engineer - Databases - Analytics')).toBe('dev')
      expect(roleFamily('Data Engineer, Analytics')).toBe('dev')
      expect(roleFamily('Software Developer, Scientist Tools')).toBe('dev')
      const analysis = 'You will run experiments, build dashboards and present insights and findings to stakeholders.'
      expect(roleFamily('Full-Stack Engineer, Analytics', analysis)).toBe('dev')
      // Without a building job, the body still decides. "Analytics Developer" names the
      // analytics work itself (labelled skip in docs/eval/real-labels-2026-12-14.json, #19).
      expect(roleFamily('Analytics Engineer')).toBe('other')
      expect(roleFamily('Sr Analytics Developer, Finance, Brokerage & Market Risk')).toBe('other')
      expect(roleFamily('Senior Data Scientist')).toBe('other')
      // Non-hybrid other-role words still win over an engineer noun.
      for (const title of ['QA Engineer, Analytics', 'Security Software Engineer - Analytics', 'Product Analytics Manager']) {
        expect(roleFamily(title), title).toBe('other')
      }
    })

    it('only hybrid titles can be overturned by the body', () => {
      const build = 'Ship and maintain production services, deploy APIs and own the pipelines.'
      for (const title of ['Data Analyst', 'Senior Product Manager', 'QA Specialist', 'Security Data Scientist', 'Marketing Analytics Lead']) {
        expect(roleFamily(title, build), title).toBe('other')
      }
    })

    it('scoreJob reads the body for a hybrid title', () => {
      const body = `${strong.description} You will ship and maintain production ML services, deploy models behind APIs and own the data pipelines.`
      expect(scoreJob({ ...strong, title: 'Data Scientist', description: body }, profile).blockers).not.toContain('otherRole')
      expect(scoreJob({ ...strong, title: 'Data Scientist' }, profile).blockers).toContain('otherRole')
    })
  })

  it('one year short is a stretch, not a blocker', () => {
    const m = scoreJob({ ...base, description: 'TypeScript, React and AWS. 4+ years of experience.' }, profile)
    expect(m.blockers).toEqual([])
    expect(m.seniority.fit).toBe('stretch')
  })

  it('a citizen or PR is not blocked by citizenship lines', () => {
    const j = { ...base, description: 'TypeScript, React and AWS. Must be a Canadian citizen.' }
    expect(scoreJob(j, { ...profile, citizenOrPR: true }).blockers).not.toContain('citizenship')
  })

  // R6 in docs/ranking-eval.md: citizenship, permanent residence or a clearance required → skip;
  // a work permit or "eligible to work in Canada" accepted → not citizens-only.
  it.each([
    ['- Must be a Canadian citizen, Permanent Resident or have a valid work permit.', false], // holdout #13 (Neo Financial)
    ['Must be a Canadian citizen or permanent resident, or hold an open work permit.', false],
    ['Must be a Canadian citizen or permanent resident, or otherwise authorized to work in Canada.', false],
    ['Must be eligible to work in Canada.', false],
    ['Must be a Canadian citizen or permanent resident.', true],
    ['Must be a Canadian citizen.', true],
    ['Must be a Canadian citizen. A valid work permit is not enough for this contract.\nSecret security clearance required.', true],
    ['Must be a Canadian citizen.\nWe are happy to support work permit holders on other teams.', true],
  ] as const)('citizenship blocker for %j: %s', (line, blocked) => {
    const m = scoreJob({ ...base, description: `TypeScript, React and AWS. ${line}` }, profile)
    expect(m.blockers.includes('citizenship')).toBe(blocked)
  })

  it('remote roles are blocked only when the profile is not open to remote', () => {
    const j = { ...base, location: 'Remote in Canada', remote: true }
    expect(scoreJob(j, profile).blockers).toEqual([])
    expect(scoreJob(j, { ...profile, openToRemote: false }).blockers).toContain('location')
  })

  it('few skills: needs 3+ skills asked and at most a quarter held', () => {
    const asked = (d: string) => scoreJob({ ...base, description: d }, profile).blockers
    expect(asked('C#, .NET, Azure and React.')).toContain('fewSkills') // 1 of 4
    expect(asked('C#, .NET and Azure.')).toContain('fewSkills') // 0 of 3
    expect(asked('C#, .NET, Azure and TypeScript, React.')).not.toContain('fewSkills') // 2 of 5
    expect(asked('C# and .NET.')).not.toContain('fewSkills') // only 2 asked: too few to judge
    expect(FEW_SKILLS_MIN_ASKED).toBe(3)
    expect(FEW_SKILLS_MAX_SHARE).toBe(0.25)
  })

  it('a single blocker is enough to fall below the apply line from a perfect 100', () => {
    expect(100 - BLOCKER_PENALTY).toBeLessThan(APPLY_THRESHOLD)
    expect(WEIGHTS.skills + WEIGHTS.location + WEIGHTS.level + WEIGHTS.pay).toBe(100)
  })
})

describe('scoreBand', () => {
  it('splits at 75 and 55', () => {
    expect(scoreBand(75)).toBe('high')
    expect(scoreBand(74)).toBe('mid')
    expect(scoreBand(54)).toBe('low')
  })
})
