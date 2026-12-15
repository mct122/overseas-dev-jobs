import { describe, expect, it } from 'vitest'
import {
  BLIND_MAX_DESCRIPTION,
  blindAgreement,
  blindExportCsv,
  blindExportJson,
  blindOrder,
  parseBlindLabels,
  setBlindLabel,
  type BlindLabels,
} from '@/lib/blind-label'
import { labelAgreement, parseLabelSample } from '@/lib/label-agreement'
import { APPLY_THRESHOLD, scoreJob } from '@/lib/match'
import { DEFAULT_PROFILE } from '@/lib/profile'
import { DEMO_JOBS } from '@/lib/sources/demo'

const at = (s: number) => new Date(Date.UTC(2026, 11, 16, 0, 0, s))
const byId = (id: string) => DEMO_JOBS.find((j) => j.id === id)!

describe('blind labels', () => {
  it('sets, changes and clears a label, keeping only the fields the scorer and export need', () => {
    const job = byId('demo-01')
    let labels: BlindLabels = setBlindLabel({}, job, 'apply', at(1))
    expect(labels[job.id]).toEqual({
      label: 'apply',
      at: at(1).toISOString(),
      job: { id: job.id, title: job.title, company: job.company, location: job.location, remote: job.remote, description: job.description, url: job.url, salaryMin: job.salaryMin, salaryMax: job.salaryMax },
    })
    expect(labels[job.id].job).not.toHaveProperty('summary')
    labels = setBlindLabel(labels, job, 'skip', at(2))
    expect(labels[job.id].label).toBe('skip')
    expect(setBlindLabel(labels, job, 'skip')).toEqual({})
    const long = setBlindLabel({}, { ...job, description: 'x'.repeat(BLIND_MAX_DESCRIPTION + 50) }, 'skip')
    expect(long[job.id].job.description).toHaveLength(BLIND_MAX_DESCRIPTION)
  })

  it('reads storage safely', () => {
    const good = setBlindLabel({}, byId('demo-02'), 'apply', at(3))
    expect(parseBlindLabels(JSON.stringify(good))).toEqual(good)
    expect(parseBlindLabels(null)).toEqual({})
    expect(parseBlindLabels('{oops')).toEqual({})
    expect(parseBlindLabels(JSON.stringify({ a: { label: 'maybe', job: { title: 'T', description: '' } }, b: { label: 'skip' }, c: null }))).toEqual({})
    expect(parseBlindLabels(JSON.stringify({ d: { label: 'skip', job: { title: 'T', description: 'D', salaryMin: -5, salaryMax: 'x', remote: 'yes' } } }))).toEqual({
      d: { label: 'skip', at: '', job: { id: 'd', title: 'T', company: '', location: '', remote: false, description: 'D', url: '', salaryMin: null, salaryMax: null } },
    })
  })

  it('orders postings the same way every time, not by score', () => {
    const order = blindOrder(DEMO_JOBS).map((j) => j.id)
    expect(blindOrder([...DEMO_JOBS].reverse()).map((j) => j.id)).toEqual(order)
    expect(new Set(order).size).toBe(DEMO_JOBS.length)
    const byScore = [...DEMO_JOBS].sort((a, b) => scoreJob(b, DEFAULT_PROFILE).score - scoreJob(a, DEFAULT_PROFILE).score).map((j) => j.id)
    expect(order).not.toEqual(byScore)
    expect(blindOrder([{ id: 'a' }, { id: 'a' }])).toHaveLength(2)
  })
})

describe('reveal agreement', () => {
  it('reports accuracy at the apply line, the all-skip baseline and AUC', () => {
    const r = blindAgreement([
      { id: 'a', title: 'A', label: 'apply', score: 90 },
      { id: 'b', title: 'B', label: 'apply', score: 40 },
      { id: 'c', title: 'C', label: 'skip', score: 70 },
      { id: 'd', title: 'D', label: 'skip', score: 10 },
      { id: 'e', title: 'E', label: 'skip', score: 40 },
    ])
    expect(r).toMatchObject({ n: 5, apply: 2, skip: 3, threshold: APPLY_THRESHOLD })
    expect(r.accuracy).toBeCloseTo(3 / 5)
    expect(r.allSkip).toBeCloseTo(3 / 5)
    // a beats c, d, e (3); b beats d, ties e (1.5): 4.5 of 6.
    expect(r.auc).toBeCloseTo(4.5 / 6)
    // Furthest from the line first: B is 25 under, C 5 over.
    expect(r.disagree.map((d) => d.id)).toEqual(['b', 'c'])
  })

  it('has no AUC with one class, and handles no labels', () => {
    expect(blindAgreement([{ id: 'a', title: 'A', label: 'skip', score: 10 }]).auc).toBeNull()
    expect(blindAgreement([])).toMatchObject({ n: 0, accuracy: 0, allSkip: 0, auc: null, disagree: [] })
  })
})

describe('export', () => {
  const labels = [
    ['demo-01', 'apply'],
    ['demo-04', 'skip'],
    ['demo-08', 'skip'],
  ].reduce<BlindLabels>((acc, [id, l], i) => setBlindLabel(acc, byId(id), l as 'apply' | 'skip', at(10 + i)), {})

  it('JSON is the label-agreement input format, so the CLI reads it as is', () => {
    const json = JSON.parse(blindExportJson(labels))
    const sample = parseLabelSample(json)
    expect(sample.postings.map((p) => [p.id, p.label])).toEqual([
      ['demo-01', 'apply'],
      ['demo-04', 'skip'],
      ['demo-08', 'skip'],
    ])
    const report = labelAgreement(sample)
    const mine = blindAgreement(Object.values(labels).map((e) => ({ id: e.job.id, title: e.job.title, label: e.label, score: scoreJob(byId(e.job.id), DEFAULT_PROFILE).score })))
    expect(report.auc).toBe(mine.auc)
    expect(report.accuracy).toBe(mine.accuracy)
  })

  it('CSV has one row per label and quotes cells with commas or quotes', () => {
    const csv = blindExportCsv(labels).trimEnd().split('\n')
    expect(csv[0]).toBe('id,title,company,location,url,label,labelled_at')
    expect(csv).toHaveLength(4)
    expect(csv[1]).toMatch(/^demo-01,"Forward Deployed Engineer, Generative AI",/)
    expect(csv[1].endsWith(`,apply,${at(10).toISOString()}`)).toBe(true)
    const odd = setBlindLabel({}, { ...byId('demo-02'), title: 'Dev "Lead"\nline' }, 'skip', at(1))
    expect(blindExportCsv(odd)).toContain('"Dev ""Lead""\nline"')
  })
})
