import { describe, expect, it } from 'vitest'
import probes from '../fixtures/probe-pairs.json'
import { BLOCKER_PENALTY, scoreJob } from '@/lib/match'
import { DEFAULT_PROFILE } from '@/lib/profile'
import type { Job } from '@/lib/types'

// Fictional pairs that differ in one field only (docs/ranking-eval.md, "Probe pairs").
// The 20 real postings labelled on 2026-12-14 had no posted salary and no
// out-of-area role, so the pay and location blockers never fired on them.
// These pairs pin down where each rule starts, so a blind label on both sides
// can show whether the rule matches the person.

const job = (id: string, patch: Partial<Job>): Job => ({
  ...probes.base,
  id,
  source: 'manual',
  salaryPredicted: false,
  contractType: null,
  postedAt: '',
  ...patch,
})

describe('probe pairs', () => {
  it.each(probes.pairs)('$id: only the blocked side gets the $blocker blocker', (pair) => {
    const blocked = scoreJob(job(`${pair.id}-blocked`, pair.blocked), DEFAULT_PROFILE)
    const clear = scoreJob(job(`${pair.id}-clear`, pair.clear), DEFAULT_PROFILE)
    expect(blocked.blockers).toEqual([pair.blocker])
    expect(clear.blockers).toEqual([])
    // Nothing else moves: same skills and level points on both sides.
    expect(blocked.breakdown.skills).toBe(clear.breakdown.skills)
    expect(blocked.breakdown.level).toBe(clear.breakdown.level)
    expect(blocked.breakdown.penalty).toBe(-BLOCKER_PENALTY)
    expect(clear.score - blocked.score).toBeGreaterThanOrEqual(BLOCKER_PENALTY)
  })

  it('every pair changes only the field it names', () => {
    for (const pair of probes.pairs) {
      const keys = new Set([...Object.keys(pair.blocked), ...Object.keys(pair.clear)])
      const allowed = pair.varies === 'pay' ? ['salaryMin', 'salaryMax'] : ['location', 'remote']
      expect([...keys].every((k) => allowed.includes(k))).toBe(true)
    }
  })

  it('the base posting alone has no blocker and no posted salary', () => {
    const base = scoreJob(job('base', {}), DEFAULT_PROFILE)
    expect(base.blockers).toEqual([])
    expect(probes.base.salaryMin).toBeNull()
    expect(DEFAULT_PROFILE.minSalary).toBe(80_000)
  })
})
