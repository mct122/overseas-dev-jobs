import { describe, expect, it } from 'vitest'
import { HOURS_PER_YEAR, hoursPerWeek, noSalaryReason, salaryFromText } from '@/lib/pay-text'

// Probe formats: the ways a posting writes pay, each read as CAD per year.

describe('salaryFromText', () => {
  it.each([
    ['Pay: $40/hour', 40 * HOURS_PER_YEAR, 40 * HOURS_PER_YEAR],
    ['$35 - $40 per hour', 35 * HOURS_PER_YEAR, 40 * HOURS_PER_YEAR],
    ['$45 hourly', 45 * HOURS_PER_YEAR, 45 * HOURS_PER_YEAR],
    ['Salary: 120k-140k', 120_000, 140_000],
    ['Salary: 120-140k', 120_000, 140_000],
    ['$120k–$140k CAD', 120_000, 140_000],
    ['C$85,000–95,000', 85_000, 95_000],
    ['$95,000 a year', 95_000, 95_000],
    ['Compensation: 120,000 - 140,000', 120_000, 140_000],
    ['Base salary range: 75,000 to 78,000 CAD per year', 75_000, 78_000],
  ])('%s', (text, min, max) => {
    expect(salaryFromText(text)).toEqual({ salaryMin: min, salaryMax: max })
  })

  it('does not convert USD: a USD-only posting has no salary', () => {
    expect(salaryFromText('Salary: USD 90,000 - 110,000')).toBeNull()
    expect(salaryFromText('US$90,000 per year')).toBeNull()
    expect(salaryFromText('Salary: 90,000 - 110,000 USD')).toBeNull()
  })

  it('uses the CAD range when a posting lists a USD one first', () => {
    expect(salaryFromText('US range: $150,000 - $180,000 USD. Canada range: $130,000 - $160,000 CAD.')).toEqual({ salaryMin: 130_000, salaryMax: 160_000 })
  })

  it('reads the same number the same way whether "$" or "CAD" marks it', () => {
    expect(salaryFromText('Salary: $100,000')).toEqual(salaryFromText('Salary: 100,000 CAD'))
  })

  it('needs a currency, a period or a pay word before a bare number', () => {
    expect(salaryFromText('3-5 years of experience')).toBeNull()
    expect(salaryFromText('We serve 10k users')).toBeNull()
    expect(salaryFromText('Range: 120,000 - 140,000')).toBeNull()
    expect(salaryFromText('Salary: competitive')).toBeNull()
  })

  it('skips money that is not pay and amounts outside a plausible range', () => {
    expect(salaryFromText('$50,000 signing bonus. Salary: $95,000 - $110,000')).toEqual({ salaryMin: 95_000, salaryMax: 110_000 })
    expect(salaryFromText('$2,000 learning budget')).toBeNull()
    expect(salaryFromText('We raised $40,000,000 in funding')).toBeNull()
    expect(salaryFromText('Pay: $5/hour')).toBeNull()
    expect(salaryFromText('Salary: $2,000,000')).toBeNull()
  })

  it('prefers an amount marked as pay over an earlier bare one', () => {
    expect(salaryFromText('Office snacks worth $30,000 a team. Salary: $90,000 - $100,000.')).toEqual({ salaryMin: 90_000, salaryMax: 100_000 })
    expect(salaryFromText('We offer $90,000 - $100,000 plus benefits.')).toEqual({ salaryMin: 90_000, salaryMax: 100_000 })
  })

  it('reads "120-140k" with the k only on the second number as thousands for both', () => {
    expect(salaryFromText('Pay range: $120-140k')).toEqual({ salaryMin: 120_000, salaryMax: 140_000 })
  })

  it('turns an hourly rate into a year at the hours the posting states', () => {
    expect(salaryFromText('Part-time, 20 hours per week. Pay: $40/hour')).toEqual({ salaryMin: 40 * 20 * 52, salaryMax: 40 * 20 * 52 })
    expect(salaryFromText('Contract role, 30 hrs/week, $50 - $60 per hour')).toEqual({ salaryMin: 50 * 30 * 52, salaryMax: 60 * 30 * 52 })
    expect(salaryFromText('Part time (15-25 hours a week). $35 hourly')).toEqual({ salaryMin: 35 * 25 * 52, salaryMax: 35 * 25 * 52 })
  })

  it('skips an hourly rate on a part-time posting that states no hours', () => {
    expect(salaryFromText('Part-time developer. Pay: $40/hour')).toBeNull()
    expect(noSalaryReason('Part-time developer. Pay: $40/hour')).toBe('part-time-no-hours')
    // A yearly salary on a part-time posting is already a year: kept.
    expect(salaryFromText('Part-time role. Salary: $45,000 a year')).toEqual({ salaryMin: 45_000, salaryMax: 45_000 })
  })

  it('says why money in the text gave no salary', () => {
    expect(noSalaryReason('Salary: USD 90,000 - 110,000')).toBe('usd-only')
    expect(noSalaryReason('Salary: $90,000')).toBeNull()
    expect(noSalaryReason('Salary: competitive')).toBeNull()
    expect(noSalaryReason('US range: $150,000 - $180,000 USD. Canada range: $130,000 - $160,000 CAD.')).toBeNull()
  })

  it('reads hours a week, defaulting to full time', () => {
    expect(hoursPerWeek('Full-time role')).toBe(40)
    expect(hoursPerWeek('About 24 hours per week')).toBe(24)
    expect(hoursPerWeek('Part-time')).toBeNull()
    expect(hoursPerWeek('Part-time, 100 hours a week')).toBeNull()
  })
})
