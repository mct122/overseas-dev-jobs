import { describe, expect, it } from 'vitest'
import { DEFAULT_PROFILE, minSalaryFromInput, parseProfile } from '@/lib/profile'
import { findSkill } from '@/lib/skills'
import { parseTracker, pipeline, removeEntry, setNote, setStatus } from '@/lib/tracker'

describe('DEFAULT_PROFILE', () => {
  it('only uses skills that exist in the dictionary', () => {
    for (const s of DEFAULT_PROFILE.skills) expect(findSkill(s)?.name).toBe(s)
  })
})

describe('parseProfile', () => {
  it('falls back to the default on bad input', () => {
    expect(parseProfile(null)).toBe(DEFAULT_PROFILE)
    expect(parseProfile('{not json')).toBe(DEFAULT_PROFILE)
  })

  it('keeps known skills, canonicalises case and clamps numbers', () => {
    const p = parseProfile(JSON.stringify({ skills: ['react', 'React', 'COBOL', 3], yearsExperience: 99, headline: 'x'.repeat(500), openToRemote: false }))
    expect(p.skills).toEqual(['React'])
    expect(p.yearsExperience).toBe(40)
    expect(p.headline).toHaveLength(120)
    expect(p.openToRemote).toBe(false)
  })
})

const job = { id: 'j1', title: 'Dev', company: 'Acme', location: 'Vancouver', url: 'https://a', source: 'demo' as const }

describe('tracker', () => {
  it('records status changes with history', () => {
    let t = setStatus({}, job, 'saved', 80, '2026-12-01T00:00:00Z')
    t = setStatus(t, job, 'applied', null, '2026-12-02T00:00:00Z')
    expect(t.j1.status).toBe('applied')
    expect(t.j1.score).toBe(80)
    expect(t.j1.history.map((h) => h.status)).toEqual(['saved', 'applied'])
    expect(setStatus(t, job, 'applied', 1)).toBe(t)
  })

  it('edits notes, removes entries and counts the pipeline', () => {
    let t = setStatus({}, job, 'interview', 70)
    t = setNote(t, 'j1', 'Call with Sam on Friday')
    expect(t.j1.note).toBe('Call with Sam on Friday')
    expect(setNote(t, 'missing', 'x')).toBe(t)
    expect(pipeline(t)).toMatchObject({ interview: 1, saved: 0 })
    expect(removeEntry(t, 'j1')).toEqual({})
  })

  it('ignores corrupt storage', () => {
    expect(parseTracker(null)).toEqual({})
    expect(parseTracker('[]')).toEqual({})
    expect(parseTracker('oops')).toEqual({})
    const good = setStatus({}, job, 'saved', 1)
    expect(parseTracker(JSON.stringify({ ...good, bad: { status: 'nope' } }))).toEqual(good)
  })
})

describe('parseProfile minSalary', () => {
  it('keeps a positive salary and drops anything else', () => {
    expect(parseProfile(JSON.stringify({ minSalary: 95000.4 })).minSalary).toBe(95000)
    expect(parseProfile(JSON.stringify({ minSalary: 9_000_000 })).minSalary).toBe(500000)
    for (const bad of [null, '', -5, 'abc', 0]) expect(parseProfile(JSON.stringify({ minSalary: bad })).minSalary).toBeNull()
    expect(parseProfile(JSON.stringify({})).minSalary).toBe(80000)
    expect(parseProfile(JSON.stringify({ minSalary: null })).minSalary).toBeNull()
    expect(parseProfile(JSON.stringify({ citizenOrPR: true })).citizenOrPR).toBe(true)
    expect(parseProfile(JSON.stringify({ citizenOrPR: 'yes' })).citizenOrPR).toBe(false)
    expect(parseProfile(JSON.stringify({ openToSenior: false })).openToSenior).toBe(false)
    expect(parseProfile(JSON.stringify({ openToSenior: 'no' })).openToSenior).toBe(true)
  })
})

describe('minSalaryFromInput', () => {
  it('reads a typed minimum salary: empty or not positive is none, rounded and capped', () => {
    expect(minSalaryFromInput('100000')).toBe(100_000)
    expect(minSalaryFromInput('95000.6')).toBe(95_001)
    expect(minSalaryFromInput('9000000')).toBe(500_000)
    for (const v of ['', ' ', '0', '-5', 'abc']) expect(minSalaryFromInput(v)).toBeNull()
  })
})
