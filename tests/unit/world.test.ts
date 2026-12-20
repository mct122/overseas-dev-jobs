import { describe, expect, it } from 'vitest'
import { annualPay, annualPayCommon, citiesByPay, PER_YEAR, WORLD_PAY } from '@/lib/world'

describe('world city: pay data', () => {
  it('has a source, reference, licence and a positive median for every city, and an exchange rate for every currency', () => {
    expect(WORLD_PAY.cities.length).toBeGreaterThanOrEqual(10)
    const ids = new Set<string>()
    for (const c of WORLD_PAY.cities) {
      expect(ids.has(c.id)).toBe(false)
      ids.add(c.id)
      expect(c.sourceUrl).toMatch(/^https:\/\//)
      expect(c.source.length).toBeGreaterThan(5)
      expect(c.reference.length).toBeGreaterThan(3)
      expect(c.licence.length).toBeGreaterThan(3)
      expect(c.median).toBeGreaterThan(0)
      expect(Object.keys(PER_YEAR)).toContain(c.period)
      expect(WORLD_PAY.fx.toCAD[c.currency]).toBeGreaterThan(0)
      expect(Math.abs(c.lat)).toBeLessThanOrEqual(90)
      expect(Math.abs(c.lon)).toBeLessThanOrEqual(180)
      if (c.low !== null) expect(c.low).toBeLessThan(c.median)
      if (c.high !== null) expect(c.high).toBeGreaterThan(c.median)
      if (c.low !== null || c.high !== null) expect(c.range).not.toBeNull()
      expect(c.name && c.nameJa && c.country && c.countryJa).toBeTruthy()
    }
    expect(WORLD_PAY.fx.toCAD.CAD).toBe(1)
  })

  it('turns hourly, weekly and monthly figures into annual pay', () => {
    expect(annualPay({ period: 'hour', low: 10, median: 20, high: null })).toEqual({ low: 20800, median: 41600, high: null })
    expect(annualPay({ period: 'week', low: null, median: 1000, high: null }).median).toBe(52000)
    expect(annualPay({ period: 'month', low: 1000, median: 2000, high: 3000 })).toEqual({ low: 12000, median: 24000, high: 36000 })
    expect(annualPay({ period: 'year', low: null, median: 99999, high: null }).median).toBe(99999)
  })

  it('converts to CAD at the stated rate and refuses an unknown currency', () => {
    expect(annualPayCommon({ period: 'year', low: null, median: 100000, high: null, currency: 'USD' }, { USD: 1.4426 }).median).toBe(144300)
    expect(() => annualPayCommon({ period: 'year', low: null, median: 1, high: null, currency: 'XYZ' }, { USD: 1 })).toThrow(/XYZ/)
  })

  it('sorts cities by pay in CAD, highest first', () => {
    const sorted = citiesByPay()
    expect(sorted[0].id).toBe('san-francisco')
    for (let i = 1; i < sorted.length; i++) expect(annualPayCommon(sorted[i - 1]).median).toBeGreaterThanOrEqual(annualPayCommon(sorted[i]).median)
  })
})
