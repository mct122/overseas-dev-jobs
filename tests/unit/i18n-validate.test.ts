import { describe, expect, it } from 'vitest'
import { formatCad, formatDate, isLang } from '@/lib/i18n-core'
import { DICT, translate } from '@/lib/i18n-dict'
import { parseAnalyzeBody, parseJob } from '@/lib/validate'
import { DEMO_JOBS } from '@/lib/sources/demo'

describe('dictionary', () => {
  it('has the same keys in English and Japanese, none empty', () => {
    expect(Object.keys(DICT.ja).sort()).toEqual(Object.keys(DICT.en).sort())
    for (const lang of ['en', 'ja'] as const) for (const v of Object.values(DICT[lang])) expect(v.trim()).not.toBe('')
  })

  it('uses the same placeholders in both languages', () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
    for (const k of Object.keys(DICT.en) as (keyof typeof DICT.en)[]) expect(vars(DICT.ja[k])).toBe(vars(DICT.en[k]))
  })

  it('fills placeholders and leaves unknown ones', () => {
    expect(translate('en', 'list.count', { n: 3 })).toBe('3 jobs')
    expect(translate('ja', 'list.count', { n: 3 })).toBe('3件')
    expect(translate('en', 'list.count')).toBe('{n} jobs')
  })

  it('formats money and dates per language', () => {
    expect(formatCad(95000, 'en')).toBe('$95,000')
    expect(formatCad(95000, 'ja')).toContain('95,000')
    expect(formatDate('2026-12-05T17:00:00Z', 'en')).toMatch(/Dec/)
    expect(formatDate('nope', 'en')).toBe('')
    expect(isLang('ja')).toBe(true)
    expect(isLang('fr')).toBe(false)
  })
})

describe('request validation', () => {
  it('accepts a job round-tripped through JSON', () => {
    const job = parseJob(JSON.parse(JSON.stringify(DEMO_JOBS[0])))
    expect(job).toEqual(DEMO_JOBS[0])
  })

  it('rejects jobs without title or description and clips fields', () => {
    expect(parseJob(null)).toBeNull()
    expect(parseJob({ title: 'x' })).toBeNull()
    const j = parseJob({ title: 't', description: 'd'.repeat(20000), salaryMin: -5, source: 'evil' })!
    expect(j.description).toHaveLength(12000)
    expect(j.salaryMin).toBeNull()
    expect(j.source).toBe('demo')
  })

  it('defaults language and profile', () => {
    const b = parseAnalyzeBody({ job: DEMO_JOBS[0], lang: 'fr' })!
    expect(b.lang).toBe('en')
    expect(b.profile.skills.length).toBeGreaterThan(5)
    expect(parseAnalyzeBody('x')).toBeNull()
  })
})
