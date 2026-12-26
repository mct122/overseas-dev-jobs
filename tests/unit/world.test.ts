import { describe, expect, it } from 'vitest'
import { annualPay, annualPayCommon, citiesByPay, cityNote, companyLabel, titleParts, payHeight, payRangeText, PER_YEAR, WORLD_PAY, worldCentre, worldJobsFor, worldPosition } from '@/lib/world'
import MAP from '@/lib/world-map.json'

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

describe('world city: range sentence', () => {
  const city = (id: string) => WORLD_PAY.cities.find((c) => c.id === id)!

  it('names a lower end by its own percentile: Berlin and Munich publish the 25th, not the 10th', () => {
    for (const id of ['berlin', 'munich']) {
      const c = city(id)
      expect(c.range).toBe('p25-p75')
      expect(payRangeText(c, annualPay(c))).toEqual({ key: 'world.rangeLow.p25-p75', low: annualPay(c).low, high: null })
    }
    expect(payRangeText(city('berlin'), annualPay(city('berlin')))!.low).toBe(66_480)
  })

  it('names the full range when both ends are published, and nothing when no range is', () => {
    expect(payRangeText(city('vancouver'), annualPay(city('vancouver')))!.key).toBe('world.range.p10-p90')
    expect(payRangeText(city('singapore'), annualPay(city('singapore')))!.key).toBe('world.range.p25-p75')
    for (const id of ['london', 'sydney', 'tokyo']) expect(payRangeText(city(id), annualPay(city(id)))).toBeNull()
    expect(payRangeText({ range: 'p10-p90' }, { low: 50_000, high: null })!.key).toBe('world.rangeLow.p10-p90')
  })
})

describe('world city: map and sample jobs', () => {
  it('places cities on an equirectangular map with north at -z', () => {
    expect(worldPosition(0, 0)).toEqual({ x: 0, z: -0 })
    const sf = worldPosition(37.77, -122.42)
    const tokyo = worldPosition(35.68, 139.69)
    expect(sf.x).toBeLessThan(tokyo.x)
    expect(worldPosition(60, 0).z).toBeLessThan(worldPosition(-30, 0).z)
    const c = worldCentre()
    expect(c.x).toBeGreaterThan(-40)
    expect(c.x).toBeLessThan(40)
  })

  it('maps pay to pillar heights from 1.5 to 12', () => {
    expect(payHeight(50, 50, 250)).toBe(1.5)
    expect(payHeight(250, 50, 250)).toBe(12)
    expect(payHeight(150, 50, 250)).toBeCloseTo(6.75)
    expect(payHeight(10, 10, 10)).toBe(12)
  })

  it('has a credited land map with closed polygons inside the world', () => {
    expect(MAP.credit).toMatch(/Natural Earth/)
    expect(MAP.land.length).toBeGreaterThan(50)
    for (const poly of MAP.land) {
      for (const ring of poly) {
        expect(ring.length).toBeGreaterThanOrEqual(3)
        for (const [x, z] of ring) {
          expect(Math.abs(x)).toBeLessThanOrEqual(180 * MAP.scale + 0.01)
          expect(Math.abs(z)).toBeLessThanOrEqual(90 * MAP.scale + 0.01)
        }
      }
    }
  })

  it('has fictional sample jobs for every hub, each in its own city', () => {
    for (const c of WORLD_PAY.cities) {
      const jobs = worldJobsFor(c.id)
      expect(jobs.length, c.id).toBeGreaterThanOrEqual(2)
      for (const j of jobs) {
        expect(j.city).toBe(c.id)
        if (c.id !== 'vancouver') {
          expect(j.company).toMatch(/\(fictional\)$/)
          expect(j.source).toBe('demo')
          expect(j.remote).toBe(false)
          expect(j.summary?.en && j.summary?.ja).toBeTruthy()
        }
      }
    }
    expect(worldJobsFor('atlantis')).toEqual([])
  })
})

describe('world city: Japanese source notes', () => {
  it('has a Japanese occupation, source, reference and licence for every city, and a Japanese note wherever there is a note', () => {
    for (const c of WORLD_PAY.cities) {
      for (const f of ['occupationJa', 'sourceJa', 'referenceJa', 'licenceJa'] as const) expect(c[f], `${c.id} ${f}`).toMatch(/[ぁ-んァ-ヶ一-龠]/)
      if (c.note) expect(c.noteJa, c.id).toMatch(/[ぁ-んァ-ヶ一-龠]/)
    }
  })

  it('shows the Japanese note in Japanese, the English one in English, and falls back to English', () => {
    const tokyo = WORLD_PAY.cities.find((c) => c.id === 'tokyo')!
    expect(cityNote(tokyo, 'reference', 'ja')).toBe('2025年6月')
    expect(cityNote(tokyo, 'reference', 'en')).toBe('June 2025')
    expect(cityNote({ ...tokyo, noteJa: undefined }, 'note', 'ja')).toBe(tokyo.note)
    expect(cityNote({ ...tokyo, note: undefined, noteJa: undefined }, 'note', 'ja')).toBeUndefined()
  })
})

describe('world city: Japanese job titles', () => {
  it('has a Japanese title for every sample job', () => {
    let n = 0
    for (const c of WORLD_PAY.cities)
      for (const j of worldJobsFor(c.id)) if (j.id.startsWith('world-')) {
          n++
          expect(j.titleJa, j.id).toMatch(/[ぁ-んァ-ヶ一-龠]/)
        }
    expect(n).toBe(30)
  })
})

describe('world city: fictional marker in the page language', () => {
  it('reads （架空） on the Japanese page and keeps English data as stored', () => {
    expect(companyLabel('Presidio Labs (fictional)', 'ja')).toBe('Presidio Labs（架空）')
    expect(companyLabel('Presidio Labs (fictional)', 'en')).toBe('Presidio Labs (fictional)')
    expect(companyLabel('Acme', 'ja')).toBe('Acme')
    for (const c of WORLD_PAY.cities)
      for (const j of worldJobsFor(c.id)) if (j.id.startsWith('world-')) expect(companyLabel(j.company, 'ja'), j.id).not.toMatch(/fictional/i)
  })
})

describe('world city: job titles wrap before the stack', () => {
  it('splits the bracketed stack off a title in either language', () => {
    expect(titleParts('Backend Engineer (Python / AWS)')).toEqual(['Backend Engineer', '(Python / AWS)'])
    expect(titleParts('バックエンドエンジニア（Python / AWS）')).toEqual(['バックエンドエンジニア', '（Python / AWS）'])
    expect(titleParts('Engineering Manager')).toEqual(['Engineering Manager', ''])
    expect(titleParts('(Python)')).toEqual(['(Python)', ''])
  })
})
