import { describe, expect, it } from 'vitest'
import { scoreJob } from '@/lib/match'
import { parsePrefs, rankingAgreement, togglePref } from '@/lib/preferences'
import { DEFAULT_PROFILE } from '@/lib/profile'
import { DEMO_JOBS } from '@/lib/sources/demo'

const job = DEMO_JOBS[0]

describe('togglePref', () => {
  it('sets, switches and clears a label', () => {
    const now = new Date('2026-12-14T00:00:00Z')
    let p = togglePref({}, job, 'yes', now)
    expect(p[job.id]).toMatchObject({ pref: 'yes', at: '2026-12-14T00:00:00.000Z' })
    p = togglePref(p, job, 'no', now)
    expect(p[job.id].pref).toBe('no')
    p = togglePref(p, job, 'no', now)
    expect(p[job.id]).toBeUndefined()
  })

  it('clips long descriptions to keep storage small', () => {
    const p = togglePref({}, { ...job, description: 'x'.repeat(10_000) }, 'yes')
    expect(p[job.id].job.description).toHaveLength(6000)
  })
})

describe('parsePrefs', () => {
  it('keeps only well-formed entries', () => {
    const raw = JSON.stringify({ a: { pref: 'yes', job, at: 'x' }, b: { pref: 'maybe', job }, c: { pref: 'no' }, d: { pref: 'no', job } })
    expect(Object.keys(parsePrefs(raw))).toEqual(['a', 'd'])
    expect(parsePrefs(raw).d.at).toBe('')
  })

  it('survives empty or broken storage', () => {
    expect(parsePrefs(null)).toEqual({})
    expect(parsePrefs('{nope')).toEqual({})
    expect(parsePrefs('null')).toEqual({})
  })
})

describe('rankingAgreement', () => {
  it('is 1 when every yes outscores every no, and lists mistakes otherwise', () => {
    expect(rankingAgreement([{ title: 'A', score: 90, pref: 'yes' }, { title: 'B', score: 40, pref: 'no' }]).ratio).toBe(1)
    const r = rankingAgreement([
      { title: 'A', score: 90, pref: 'yes' },
      { title: 'B', score: 60, pref: 'yes' },
      { title: 'C', score: 70, pref: 'no' },
      { title: 'D', score: 60, pref: 'no' },
    ])
    // A>C, A>D, B<C, B=D (half) -> 2.5 / 4
    expect(r.ratio).toBe(0.625)
    expect(r.misordered).toEqual([{ yes: 'B', no: 'C' }])
  })

  it('needs at least one yes and one no', () => {
    expect(rankingAgreement([{ title: 'A', score: 90, pref: 'yes' }]).ratio).toBeNull()
  })

  it('puts the resume profile\'s obvious yes jobs above its obvious no jobs', () => {
    const byId = (id: string) => DEMO_JOBS.find((j) => j.id === id)!
    const yes = ['demo-01', 'demo-02', 'demo-03'].map((id) => ({ title: id, pref: 'yes' as const, score: scoreJob(byId(id), DEFAULT_PROFILE).score }))
    const no = ['demo-04', 'demo-05', 'demo-12'].map((id) => ({ title: id, pref: 'no' as const, score: scoreJob(byId(id), DEFAULT_PROFILE).score }))
    expect(rankingAgreement([...yes, ...no]).ratio).toBe(1)
  })
})
