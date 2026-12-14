import { describe, expect, it } from 'vitest'
import { benchmarkFor, compareSalary, nocForTitle, SALARY_SOURCE } from '@/lib/salary'
import { percentile, summarise, toAnnual } from '@/scripts/salary-lib.mjs'

describe('nocForTitle', () => {
  it.each([
    ['Full-Stack Developer', '21232'],
    ['Senior Software Engineer', '21231'],
    ['Frontend Developer (React)', '21234'],
    ['Data Engineer', '21223'],
    ['DevOps Engineer', '21222'],
    ['Data Scientist', '21211'],
    ['Engineering Manager', '20012'],
    ['Product Manager', '21232'],
  ])('%s -> %s', (title, noc) => {
    expect(nocForTitle(title)).toBe(noc)
  })
})

describe('benchmarkFor', () => {
  it('uses the BC row for the same NOC, even from few ads', () => {
    const b = benchmarkFor('Software Developer')!
    expect(b.scope).toBe('British Columbia')
    expect(b.noc).toBe('21232')
    expect(b.p25).toBeLessThanOrEqual(b.median)
    expect(b.median).toBeLessThanOrEqual(b.p75)
    const eng = benchmarkFor('Senior Software Engineer')!
    expect([eng.scope, eng.noc]).toEqual(['British Columbia', '21231'])
  })

  it('falls back to Canada only when BC has no row for the NOC', () => {
    const b = benchmarkFor('Data Scientist')!
    expect([b.scope, b.noc]).toEqual(['Canada', '21211'])
  })

  it('labels the benchmark by sample size and scope', async () => {
    const { benchmarkQuality, RELIABLE_COUNT } = await import('@/lib/salary')
    expect(RELIABLE_COUNT).toBe(30)
    expect(benchmarkQuality(benchmarkFor('DevOps Engineer')!)).toBe('reliable')
    expect(benchmarkQuality(benchmarkFor('Software Developer')!)).toBe('reference')
    expect(benchmarkQuality(benchmarkFor('Data Scientist')!)).toBe('national')
    expect(benchmarkQuality({ scope: 'British Columbia', count: 29 })).toBe('reference')
    expect(benchmarkQuality({ scope: 'British Columbia', count: 30 })).toBe('reliable')
  })

  it('names its source and licence', () => {
    expect(SALARY_SOURCE.licence).toBe('Open Government Licence - Canada')
    expect(SALARY_SOURCE.url).toContain('open.canada.ca')
  })
})

describe('compareSalary', () => {
  const bench = { scope: 'BC', noc: '1', occupation: 'x', count: 10, p25: 80000, median: 90000, p75: 100000 }
  it('places the midpoint against the middle half', () => {
    expect(compareSalary({ salaryMin: 110000, salaryMax: 130000 }, bench)).toBe('above')
    expect(compareSalary({ salaryMin: 85000, salaryMax: 95000 }, bench)).toBe('within')
    expect(compareSalary({ salaryMin: 50000, salaryMax: null }, bench)).toBe('below')
    expect(compareSalary({ salaryMin: null, salaryMax: null }, bench)).toBeNull()
    expect(compareSalary({ salaryMin: 1, salaryMax: 2 }, null)).toBeNull()
  })
})

describe('salary-lib (Job Bank builder)', () => {
  it('converts pay periods to annual midpoints', () => {
    expect(toAnnual(80000, 100000, 'Year')).toBe(90000)
    expect(toAnnual(40, 50, 'Hour')).toBe(93600)
    expect(toAnnual(5000, NaN, 'Month')).toBe(60000)
    expect(toAnnual(1500, 1500, 'Week')).toBe(78000)
  })

  it('drops unusable values', () => {
    expect(toAnnual(NaN, NaN, 'Year')).toBeNull()
    expect(toAnnual(100, 100, 'Year')).toBeNull()
    expect(toAnnual(50000, 50000, 'Shift')).toBeNull()
  })

  it('summarises percentiles', () => {
    expect(percentile([], 0.5)).toBeNull()
    expect(summarise([100, 300, 200, 400])).toEqual({ count: 4, p25: 175, median: 250, p75: 325 })
  })
})

describe('benchmarkReliable', () => {
  it('marks ranges from fewer than 30 ads as rough references', async () => {
    const { benchmarkReliable } = await import('@/lib/salary')
    expect(benchmarkReliable({ ...benchmarkFor('Software Developer')!, count: 29 })).toBe(false)
    expect(benchmarkReliable({ ...benchmarkFor('Software Developer')!, count: 30 })).toBe(true)
  })
})
