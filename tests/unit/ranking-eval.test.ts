import { describe, expect, it } from 'vitest'
import fixture from '../fixtures/ranking-eval.json'
import { APPLY_THRESHOLD, scoreJob } from '@/lib/match'
import { DEFAULT_PROFILE } from '@/lib/profile'
import { accuracyAt, ndcgAt, precisionAt, rank } from '@/lib/ranking-eval'

import { expandSkills } from '@/lib/skills'
import type { Job, Profile } from '@/lib/types'

type Posting = (typeof fixture.postings)[number]

const toJob = (p: Posting): Job => ({
  id: p.id,
  source: 'demo',
  title: p.title,
  company: p.company,
  location: p.location,
  remote: p.remote,
  description: p.description,
  url: 'https://example.com',
  salaryMin: p.salaryMin,
  salaryMax: p.salaryMax,
  salaryPredicted: false,
  contractType: null,
  postedAt: '2026-12-01T00:00:00Z',
})

/** The label rules from docs/ranking-eval.md, applied to the hand-recorded facts (not to the scorer). */
function labelFromRules(p: Posting): 'apply' | 'skip' {
  const have = expandSkills(DEFAULT_PROFILE.skills)
  const covered = p.facts.asks.filter((s) => have.has(s)).length / p.facts.asks.length
  const payOk = p.salaryMax === null || p.salaryMax >= DEFAULT_PROFILE.minSalary!
  const yearsOk = p.facts.minYears === null || p.facts.minYears <= DEFAULT_PROFILE.yearsExperience + 1
  return covered >= 0.5 && p.facts.locationOk && p.facts.levelOk && yearsOk && payOk && p.facts.authOk ? 'apply' : 'skip'
}

// The written rules (R3, R4) treat senior titles and 2+ extra years as skip, which is
// the profile with "open to senior roles" off. The owner's real labels later showed
// the opposite preference (docs/eval), so the default profile now has it on.
const RULES_PROFILE: Profile = { ...DEFAULT_PROFILE, openToSenior: false }

const scored = fixture.postings.map((p) => ({
  id: p.id,
  title: p.title,
  score: scoreJob(toJob(p), RULES_PROFILE).score,
  relevant: p.label === 'apply',
}))
const ranked = rank(scored)

// Regression floors, a little under the values measured when the set was written
// (reported in the README). A scoring change that drops below them fails CI.
const FLOOR = { precisionAt5: 0.8, ndcgAt10: 0.9, accuracy: 0.9 }

describe('ranking evaluation set', () => {
  it('has about 20 fictional postings with both labels', () => {
    expect(fixture.postings.length).toBeGreaterThanOrEqual(20)
    expect(new Set(fixture.postings.map((p) => p.id)).size).toBe(fixture.postings.length)
    expect(scored.some((s) => s.relevant)).toBe(true)
    expect(scored.some((s) => !s.relevant)).toBe(true)
  })

  it('labels follow the written rules exactly', () => {
    for (const p of fixture.postings) expect(labelFromRules(p), p.id).toBe(p.label)
  })

  it('ranks apply above skip well enough', () => {
    const metrics = {
      precisionAt5: precisionAt(ranked, 5),
      ndcgAt10: ndcgAt(ranked, 10),
      accuracy: accuracyAt(scored, APPLY_THRESHOLD),
    }
    console.info('ranking-eval', JSON.stringify(metrics), ranked.map((r) => `${r.id}:${r.score}${r.relevant ? '+' : '-'}`).join(' '))
    expect(metrics.precisionAt5).toBeGreaterThanOrEqual(FLOOR.precisionAt5)
    expect(metrics.ndcgAt10).toBeGreaterThanOrEqual(FLOOR.ndcgAt10)
    expect(metrics.accuracy).toBeGreaterThanOrEqual(FLOOR.accuracy)
  })
})

describe('metrics', () => {
  const items = [
    { id: 'a', score: 90, relevant: true },
    { id: 'b', score: 80, relevant: false },
    { id: 'c', score: 70, relevant: true },
    { id: 'd', score: 10, relevant: false },
  ]
  it('computes precision@k, NDCG@k and accuracy', () => {
    const r = rank(items)
    expect(precisionAt(r, 2)).toBe(0.5)
    expect(precisionAt([], 5)).toBe(0)
    expect(ndcgAt(r, 3)).toBeCloseTo((1 + 1 / Math.log2(4)) / (1 + 1 / Math.log2(3)), 6)
    expect(ndcgAt(rank(items.map((i) => ({ ...i, relevant: false }))), 3)).toBe(0)
    expect(accuracyAt(items, 75)).toBe(0.5)
    expect(accuracyAt(items, 65)).toBe(0.75)
    expect(accuracyAt([], 50)).toBe(0)
  })

  it('breaks score ties by id', () => {
    expect(rank([{ id: 'b', score: 1, relevant: true }, { id: 'a', score: 1, relevant: false }]).map((x) => x.id)).toEqual(['a', 'b'])
  })
})
