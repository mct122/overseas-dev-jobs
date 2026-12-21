import { describe, expect, it } from 'vitest'
import example from '../fixtures/label-sample.example.json'
import { agreementMarkdown, blockerCoverage, labelAgreement, NEAR_THRESHOLD_MARGIN, noSalaryNote, parseLabelSample, weightedFit, type LabelSample } from '@/lib/label-agreement'
import { APPLY_THRESHOLD, ROLE_GATE_CAP } from '@/lib/match'
import { MATCH_BLOCKERS } from '@/lib/types'

// Fictional example only: the owner's real labels are not in the repo.
const sample = parseLabelSample(example)
const r = labelAgreement(sample)
const score = (id: string) => r.scored.find((p) => p.id === id)!.score

describe('label agreement (fictional example)', () => {
  it('parses the documented schema and fills defaults', () => {
    expect(sample.postings).toHaveLength(7)
    expect(parseLabelSample({ postings: [{ id: 'a', title: 'Dev', label: 'apply' }, { id: 'b', title: 'Dev', label: 'skip' }] }).postings[0]).toMatchObject({
      remote: false,
      salaryMin: null,
      description: '',
    })
  })

  it('rejects bad labels, interest outside 1-5 and too few postings', () => {
    const p = { id: 'a', title: 'Dev' }
    expect(() => parseLabelSample({ postings: [{ ...p, label: 'maybe' }, { ...p, label: 'skip' }] })).toThrow()
    expect(() => parseLabelSample({ postings: [{ ...p, label: 'apply', interest: 6 }, { ...p, label: 'skip' }] })).toThrow()
    expect(() => parseLabelSample({ postings: [{ ...p, label: 'apply' }] })).toThrow()
  })

  it('counts apply/skip pairs and AUC from the scores', () => {
    expect([r.n, r.apply, r.skip]).toEqual([7, 3, 4])
    expect(r.pairs.total).toBe(12)
    expect(r.pairs.correct + r.pairs.ties + r.pairs.wrong).toBe(12)
    expect(r.auc).toBeCloseTo((r.pairs.correct + r.pairs.ties / 2) / 12, 10)
    // The analyst role fits on paper but was a skip. The role gate caps it at
    // ROLE_GATE_CAP, so it no longer outranks the relocation apply (it did before).
    expect(score('ex-7')).toBe(ROLE_GATE_CAP)
    expect(r.wrongPairs.map((w) => `${w.apply.id}<${w.skip.id}`)).not.toContain('ex-5<ex-7')
    // Toronto is a location blocker, so the relocation "apply" falls below the line.
    expect(score('ex-5')).toBeLessThan(APPLY_THRESHOLD)
    expect(r.misclassified.map((p) => p.id)).toContain('ex-5')
    expect(r.accuracy).toBeCloseTo((7 - r.misclassified.length) / 7, 10)
  })

  it('lists wrongly ordered pairs, largest gap first', () => {
    const shown = { postings: sample.postings.map((p, i) => ({ ...p, labelingScore: [50, 80, 70, 60, 20, 10, 90][i] })) }
    const w = labelAgreement(shown, { scorer: 'labeling' })
    expect(w.wrongPairs.map((x) => `${x.apply.id}<${x.skip.id}`)).toEqual(['ex-5<ex-7', 'ex-5<ex-3', 'ex-1<ex-7', 'ex-5<ex-4', 'ex-1<ex-3', 'ex-1<ex-4', 'ex-2<ex-7'])
    expect(w.wrongPairs.every((x) => x.apply.score <= x.skip.score)).toBe(true)
    expect(w.wrongPairs.map((x) => x.gap)).toEqual([...w.wrongPairs.map((x) => x.gap)].sort((a, b) => b - a))
    expect(w.auc!).toBeLessThan(1)
    const md = agreementMarkdown(w, { source: 'x', date: 'd', maxPairs: 2 })
    expect(md).toContain('## Wrongly ordered pairs (7)')
    expect(md).toContain('| ex-5: Frontend Developer | 20 | ex-7: Data Analyst | 90 |')
    expect(md).toContain('5 more not listed.')
  })

  it('uses interest pairs only when both have different values', () => {
    expect(r.interestPairs.total).toBe(21 - 2) // ex-4/ex-5 share 3, ex-3/ex-7 share 2
    const noInterest = labelAgreement({ postings: sample.postings.map((p) => ({ ...p, interest: undefined })) } as LabelSample)
    expect(noInterest.interestPairs).toEqual({ total: 0, correct: 0, agreement: null })
  })

  it('handles ties and a single class', () => {
    const p = (id: string, label: 'apply' | 'skip') => ({ ...sample.postings[0], id, label })
    const tied = labelAgreement({ postings: [p('a', 'apply'), p('b', 'skip')] })
    expect(tied.pairs).toMatchObject({ total: 1, ties: 1, correct: 0, agreement: 0 })
    expect(tied.auc).toBe(0.5)
    const one = labelAgreement({ postings: [p('a', 'apply'), p('b', 'apply')] })
    expect(one.auc).toBeNull()
    expect(one.pairs.agreement).toBeNull()
  })

  it('applies a profile override', () => {
    const relocate = labelAgreement({ ...sample, profile: { openToRemote: true, yearsExperience: 8 } })
    expect(relocate.scored.find((p) => p.id === 'ex-4')!.match!.blockers).not.toContain('aboveLevel')
  })

  it('reports precision@k and can use the scores shown at labelling time', () => {
    expect(r.precision.map((p) => p.k)).toEqual([5, 10])
    const shown = { postings: sample.postings.map((p, i) => ({ ...p, labelingScore: [90, 80, 10, 20, 70, 30, 60][i] })) }
    const old = labelAgreement(shown, { scorer: 'labeling', ks: [3] })
    expect(old.scorer).toBe('labeling')
    expect(old.scored.every((p) => p.match === null)).toBe(true)
    expect(old.precision).toEqual([{ k: 3, value: 1 }]) // ex-1 (90), ex-2 (80), ex-5 (70): all apply
    expect(agreementMarkdown(old, { source: 'x', date: 'd' })).toContain('labelling-time score (no breakdown)')
    expect(() => labelAgreement(sample, { scorer: 'labeling' })).toThrow(/no labelingScore/)
  })

  it('writes a markdown report with metrics, misclassified postings and breakdowns', () => {
    const md = agreementMarkdown(r, { source: 'tests/fixtures/label-sample.example.json', date: '2026-12-14', maxPairs: 1 })
    expect(md).toMatch(/^# Owner label agreement/)
    expect(md).toContain('| AUC')
    expect(md).toContain('Interest pairs')
    expect(md).toMatch(/ex-5: Frontend Developer \| apply \| \d+ \| skills \d+, location \d+, level \d+, pay \d+; blockers: location/)
    if (r.wrongPairs.length > 1) expect(md).toContain(`${r.wrongPairs.length - 1} more not listed.`)
    const clean = agreementMarkdown(labelAgreement({ postings: [sample.postings[0], sample.postings[5]] }), { source: 'x', date: 'd' })
    expect(clean).toContain('None.')
    const noInterest = agreementMarkdown(labelAgreement({ postings: [{ ...sample.postings[0], interest: undefined }, sample.postings[5]] }), { source: 'x', date: 'd' })
    expect(noInterest).not.toContain('Interest pairs ordered')
  })
})

describe('blocker coverage', () => {
  it('lists every blocker, counts how often each fired and on how many applies', () => {
    const c = r.blockerCoverage!
    expect(c.map((x) => x.blocker)).toEqual(MATCH_BLOCKERS)
    for (const x of c) {
      const hit = r.scored.filter((p) => p.match!.blockers.includes(x.blocker))
      expect(x.fired).toBe(hit.length)
      expect(x.firedOnApply).toBe(hit.filter((p) => p.label === 'apply').length)
      expect(x.redundant).toBe(hit.filter((p) => weightedFit(p.match!) < APPLY_THRESHOLD).length)
      expect(x.redundant).toBeLessThanOrEqual(x.fired)
      expect(x.redundantNear).toBeLessThanOrEqual(x.redundant)
    }
    // The relocation "apply" in Toronto fires the location blocker on an apply.
    expect(c.find((x) => x.blocker === 'location')!.firedOnApply).toBeGreaterThan(0)
    expect(r.withSalary).toBe(r.scored.filter((p) => p.salaryMin !== null || p.salaryMax !== null).length)
    expect(r.noSalaryBecause.usdOnly + r.noSalaryBecause.partTimeNoHours).toBeLessThanOrEqual(r.n - r.withSalary)
  })

  it('counts postings left without a salary only because their pay is USD or part-time hourly', () => {
    const sample = parseLabelSample({
      postings: [
        { id: 'u', title: 'Frontend Developer', company: 'A', location: 'Vancouver, BC', remote: true, description: 'React. Salary: USD 120,000 - 140,000', label: 'apply' },
        { id: 'p', title: 'Frontend Developer', company: 'B', location: 'Vancouver, BC', remote: true, description: 'React. Part-time. Pay: $40/hour', label: 'skip' },
        { id: 'n', title: 'Frontend Developer', company: 'C', location: 'Vancouver, BC', remote: true, description: 'React.', label: 'skip' },
      ],
    })
    const rep = labelAgreement(sample)
    expect(rep.noSalaryBecause).toEqual({ usdOnly: 1, partTimeNoHours: 1 })
    expect(noSalaryNote(rep)).toBe('no salary because pay is 1 only in USD, 1 part-time hourly with no hours')
    expect(agreementMarkdown(rep, { source: 'x', date: 'd' })).toContain('Pay rule neutral on: no salary because pay is 1 only in USD, 1 part-time hourly with no hours.')
    expect(noSalaryNote({ noSalaryBecause: { usdOnly: 0, partTimeNoHours: 0 } })).toBe('')
  })

  it('names the blockers that never fired in the report', () => {
    const md = agreementMarkdown(r, { source: 'x', date: 'd' })
    const never = r.blockerCoverage!.filter((x) => x.fired === 0).map((x) => x.blocker)
    expect(md).toContain('## Blocker coverage')
    expect(md).toContain(`${r.withSalary} of ${r.n} postings have a posted salary.`)
    if (never.length) expect(md).toContain(`Never fired (untested by these labels): ${never.join(', ')}.`)
  })

  it('reports every blocker fired when none is missing', () => {
    const all = MATCH_BLOCKERS.map((blocker) => ({ blocker, fired: 1, firedOnApply: 0, redundant: 0, redundantNear: 0 }))
    expect(agreementMarkdown({ ...r, blockerCoverage: all }, { source: 'x', date: 'd' })).toContain('Every blocker fired at least once.')
  })

  it('counts a fire as redundant only when the weights alone are below the threshold', () => {
    const base = r.scored.find((p) => p.match!.blockers.length > 0)!
    const at = (fit: number) => ({
      ...base,
      match: { ...base.match!, blockers: ['pay' as const], breakdown: { skills: fit, location: 0, level: 0, pay: 0, japanese: 0, penalty: -40, roleCap: 0 } },
    })
    const c = (fit: number) => blockerCoverage([at(fit)])!.find((x) => x.blocker === 'pay')!
    expect(c(APPLY_THRESHOLD - 1)).toMatchObject({ fired: 1, redundant: 1 })
    expect(c(APPLY_THRESHOLD)).toMatchObject({ fired: 1, redundant: 0 })
    expect(weightedFit(at(80).match)).toBe(80)
  })

  it('splits redundant fires into near the threshold and far below it', () => {
    const base = r.scored.find((p) => p.match!.blockers.length > 0)!
    const at = (fit: number) => ({
      ...base,
      match: { ...base.match!, blockers: ['pay' as const], breakdown: { skills: fit, location: 0, level: 0, pay: 0, japanese: 0, penalty: -40, roleCap: 0 } },
    })
    const c = (...fits: number[]) => blockerCoverage(fits.map(at))!.find((x) => x.blocker === 'pay')!
    const edge = APPLY_THRESHOLD - NEAR_THRESHOLD_MARGIN
    expect(c(APPLY_THRESHOLD - 1)).toMatchObject({ redundant: 1, redundantNear: 1 })
    expect(c(edge)).toMatchObject({ redundant: 1, redundantNear: 1 })
    expect(c(edge - 1)).toMatchObject({ redundant: 1, redundantNear: 0 })
    expect(c(APPLY_THRESHOLD)).toMatchObject({ redundant: 0, redundantNear: 0 })
    expect(c(APPLY_THRESHOLD - 1, edge - 1, 90)).toMatchObject({ fired: 3, redundant: 2, redundantNear: 1 })
  })

  it('explains and tabulates redundant fires in the report', () => {
    const md = agreementMarkdown(r, { source: 'x', date: 'd' })
    expect(md).toContain(`already put below ${r.threshold}`)
    expect(md).toContain('| Blocker | Fired | On apply | Redundant | Redundant, near |')
    expect(md).toContain(`within ${NEAR_THRESHOLD_MARGIN} points of ${r.threshold}`)
  })

  it('is null with the labelling-time scorer (no breakdown to count)', () => {
    const shown = { postings: sample.postings.map((p) => ({ ...p, labelingScore: 50 })) }
    const w = labelAgreement(shown, { scorer: 'labeling' })
    expect(w.blockerCoverage).toBeNull()
    expect(blockerCoverage(w.scored)).toBeNull()
    expect(agreementMarkdown(w, { source: 'x', date: 'd' })).not.toContain('## Blocker coverage')
  })
})
