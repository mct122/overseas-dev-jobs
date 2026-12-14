import { describe, expect, it } from 'vitest'
import { activeProfile, parseScoreFor } from '@/lib/onboarding'
import { DEFAULT_PROFILE } from '@/lib/profile'
import { extractResume, RESUME_MAX_CHARS } from '@/lib/resume'

// Fictional resumes: no real person, company or address.
const EN = `Alex Example — Backend Developer
Vancouver, BC

Summary: Backend developer with 6+ years of professional experience building REST APIs in Java and Spring Boot.

Experience
Northwind Logistics (fictional) — Software Developer, 2021 – Present
- Built services on AWS (Lambda, S3) with PostgreSQL and Docker.
- Wrote unit tests with JUnit; led code reviews.
Contoso Retail (fictional) — Junior Developer, 2018 – 2021
- React and TypeScript front end, GitHub Actions for CI/CD.`

const JA = `職務経歴書（架空）
東京都在住

開発経験：5年
2020年4月〜現在　架空商事株式会社　Java、Spring Boot、AWS、PostgreSQL を使った業務システム開発
2018年4月〜2020年3月　サンプル技研（架空）　Python と Django で社内ツール開発、Git、Docker
テスト（JUnit）とコードレビューを担当。`

describe('extractResume', () => {
  it('finds skills with the scorer’s dictionary, stated years and the city in English', () => {
    const r = extractResume(EN, 2026)
    expect(r.skills).toEqual(
      expect.arrayContaining(['Java', 'TypeScript', 'Spring', 'React', 'AWS', 'Docker', 'CI/CD', 'Git', 'PostgreSQL', 'REST APIs', 'Testing', 'Code review']),
    )
    expect(r.skills).not.toContain('Python')
    expect(r.years).toBe(6)
    expect(r.yearsFrom).toBe('stated')
    expect(r.location).toBe('Vancouver, BC')
  })

  it('reads Japanese text: Latin skill names, 経験N年 and the city', () => {
    const r = extractResume(JA, 2026)
    expect(r.skills).toEqual(expect.arrayContaining(['Java', 'Spring', 'AWS', 'PostgreSQL', 'Python', 'Django', 'Git', 'Docker', 'Testing']))
    expect(r.years).toBe(5)
    expect(r.yearsFrom).toBe('stated')
    expect(r.location).toBe('Tokyo')
  })

  it('falls back to dated roles, counting overlaps once', () => {
    expect(extractResume('Dev, 2019 - 2021. Dev, 2020 – Present. Volunteer 2010 to 2011', 2026)).toMatchObject({ years: 8, yearsFrom: 'dates' })
    expect(extractResume('2018年4月〜2020年3月 開発。2022年〜現在 開発。', 2026)).toMatchObject({ years: 6, yearsFrom: 'dates' })
    expect(extractResume('Engineer, Apr 2021 to now', 2026).years).toBe(5)
  })

  it('takes the largest stated number and ignores impossible ones', () => {
    expect(extractResume('2 years of React experience; 8 years of experience in software', 2026).years).toBe(8)
    expect(extractResume('5年以上の開発経験', 2026).years).toBe(5)
    expect(extractResume('99 years of experience', 2026).years).toBeNull()
    expect(extractResume('Planned 2030 - 2032', 2026).years).toBeNull()
  })

  it('returns nothing when the text gives no clue, and reads only the first part of a huge paste', () => {
    expect(extractResume('', 2026)).toEqual({ skills: [], years: null, yearsFrom: null, location: null })
    expect(extractResume('I like cooking and hiking.', 2026)).toEqual({ skills: [], years: null, yearsFrom: null, location: null })
    expect(extractResume('x'.repeat(RESUME_MAX_CHARS) + ' Kubernetes', 2026).skills).toEqual([])
  })
})

describe('scored for you or for the sample', () => {
  const own = { ...DEFAULT_PROFILE, skills: ['Go', 'Kubernetes'], yearsExperience: 2 }

  it('uses the visitor\u2019s profile unless they chose the sample or have none', () => {
    expect(activeProfile(own, 'me')).toBe(own)
    expect(activeProfile(own, 'sample')).toBe(DEFAULT_PROFILE)
    expect(activeProfile({ ...DEFAULT_PROFILE }, 'me')).toBe(DEFAULT_PROFILE)
  })

  it('reads the stored choice, defaulting to the visitor', () => {
    expect(parseScoreFor('"sample"')).toBe('sample')
    expect(parseScoreFor('"me"')).toBe('me')
    expect(parseScoreFor(null)).toBe('me')
    expect(parseScoreFor('{bad')).toBe('me')
  })
})
