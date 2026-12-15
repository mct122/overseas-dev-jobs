import { describe, expect, it } from 'vitest'
import { fixedBlockers, improvements, reasons, STRETCH_FLOOR, verdict } from '@/lib/explain'
import { DICT } from '@/lib/i18n-dict'
import { cardReasons, CARD_REASON_SKILLS, changedFilters, compareMatch, DEFAULT_LIST, hasFilters, hasScoreTies, resolveListState, sortRanked, toListItem, toQuery, visibleJobs, withReasons, type Ranked } from '@/lib/list-state'
import { hideJob, isSaved, parseHidden, toggleSaved, unhideJob } from '@/lib/marks'
import { APPLY_THRESHOLD, scoreJob } from '@/lib/match'
import { isSampleProfile, nextStep, ONBOARDING_STEPS, parseOnboarding, prevStep } from '@/lib/onboarding'
import { DEFAULT_PROFILE } from '@/lib/profile'
import { DEMO_JOBS } from '@/lib/sources/demo'
import { setStatus } from '@/lib/tracker'
import type { Job, MatchResult } from '@/lib/types'

const byId = (id: string) => DEMO_JOBS.find((j) => j.id === id)!
const ranked: Ranked[] = DEMO_JOBS.map((job) => ({ job, match: scoreJob(job, DEFAULT_PROFILE) }))

describe('list state (URL and storage)', () => {
  it('uses the default with nothing saved', () => {
    expect(resolveListState('', null)).toEqual(DEFAULT_LIST)
  })

  it('reads the URL first, then storage', () => {
    const stored = JSON.stringify({ ...DEFAULT_LIST, remote: true, sort: 'pay' })
    expect(resolveListState('?min=65&sort=newest', stored)).toEqual({ ...DEFAULT_LIST, min: 65, sort: 'newest' })
    expect(resolveListState('', stored)).toEqual({ ...DEFAULT_LIST, remote: true, sort: 'pay' })
    // Unrelated parameters do not count as a list state.
    expect(resolveListState('?utm=x', stored).remote).toBe(true)
  })

  it('cleans bad values', () => {
    expect(resolveListState('?min=55&sort=random&view=trash&remote=yes', null)).toEqual(DEFAULT_LIST)
    expect(resolveListState('', '{broken')).toEqual(DEFAULT_LIST)
    expect(resolveListState('', '[1,2]')).toEqual(DEFAULT_LIST)
    expect(resolveListState('', JSON.stringify({ q: 7, where: 'x'.repeat(300) })).where).toHaveLength(100)
  })

  it('writes only what differs from the default and round-trips', () => {
    expect(toQuery(DEFAULT_LIST)).toBe('')
    const s = { q: 'react', where: 'Remote', remote: true, min: 80, sort: 'pay' as const, view: 'saved' as const }
    const q = toQuery(s)
    expect(q).toBe('?q=react&where=Remote&remote=1&min=80&sort=pay&view=saved')
    expect(resolveListState(q, null)).toEqual(s)
  })

  it('knows when filters are on', () => {
    expect(hasFilters(DEFAULT_LIST)).toBe(false)
    expect(hasFilters({ ...DEFAULT_LIST, remote: true })).toBe(true)
    expect(hasFilters({ ...DEFAULT_LIST, min: 40 })).toBe(true)
    expect(hasFilters({ ...DEFAULT_LIST, sort: 'pay' })).toBe(false)
  })

  it('counts the settings behind the phone Filters button that differ from the default', () => {
    expect(changedFilters(DEFAULT_LIST)).toBe(0)
    expect(changedFilters({ ...DEFAULT_LIST, remote: true })).toBe(1)
    expect(changedFilters({ ...DEFAULT_LIST, remote: true, min: 65, sort: 'newest' })).toBe(3)
    // Search terms and the view are not behind the button.
    expect(changedFilters({ ...DEFAULT_LIST, q: 'go', where: 'Remote', view: 'saved' })).toBe(0)
  })
})

describe('sorting and views', () => {
  it('sorts by match, pay and date, with stable ties', () => {
    const byMatch = sortRanked(ranked, 'match').map((r) => r.match.score)
    expect(byMatch).toEqual([...byMatch].sort((a, b) => b - a))
    const pay = sortRanked(ranked, 'pay')
    expect(pay[0].job.id).toBe('demo-05') // 150-180k
    expect(pay.at(-1)!.job.id).toBe('demo-04') // 45-52k
    const newest = sortRanked(ranked, 'newest').map((r) => r.job.postedAt)
    expect(newest).toEqual([...newest].sort().reverse())
    // Equal scores: the stated tie-break, the same every time.
    const tie = sortRanked(ranked, 'match')
    expect(sortRanked([...ranked].reverse(), 'match').map((r) => r.job.id)).toEqual(tie.map((r) => r.job.id))
  })

  it('breaks equal scores by matched skills, then the newer posting, then the id, and never changes a score', () => {
    const item = (id: string, score: number, matched: number, postedAt: string) => ({
      job: { ...byId('demo-01'), id, postedAt },
      match: { score, matched: { length: matched } },
    })
    const items = [
      item('e', 70, 3, '2026-12-01T00:00:00Z'),
      item('d', 70, 3, '2026-12-01T00:00:00Z'),
      item('c', 70, 3, '2026-12-09T00:00:00Z'),
      item('b', 70, 5, '2026-11-01T00:00:00Z'),
      item('a', 90, 0, '2026-01-01T00:00:00Z'),
    ]
    const order = (list: typeof items) => sortRanked(list, 'match').map((r) => r.job.id)
    // Higher score first; then 5 matched skills before 3; then newest; then id (d before e).
    expect(order(items)).toEqual(['a', 'b', 'c', 'd', 'e'])
    // Whatever order the jobs arrive in.
    expect(order([...items].reverse())).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(order([items[2], items[4], items[0], items[3], items[1]])).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(compareMatch(items[1], items[0])).toBeLessThan(0)
    expect(compareMatch(items[0], items[0])).toBe(0)
    // Scores are untouched: only the order of equal ones is decided.
    expect(sortRanked(items, 'match').map((r) => r.match.score)).toEqual([90, 70, 70, 70, 70])
    // Pay and date ties fall back to the same order.
    expect(sortRanked(items, 'pay').map((r) => r.job.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('tells when the list has equal scores, and the demo ties follow the rule', () => {
    expect(hasScoreTies(ranked)).toBe(true)
    expect(hasScoreTies(ranked.filter((r) => r.match.score >= 80 && r.job.id !== 'demo-02'))).toBe(false)
    expect(hasScoreTies([])).toBe(false)
    // demo-01 and demo-02 both score 92; demo-01 matches more skills.
    const ids = sortRanked(ranked, 'match').map((r) => r.job.id)
    expect(ids.indexOf('demo-01')).toBeLessThan(ids.indexOf('demo-02'))
    // demo-07 and demo-11 both score 78 with 3 matched skills; demo-11 is newer.
    expect(ids.indexOf('demo-11')).toBeLessThan(ids.indexOf('demo-07'))
    // The server list keeps the count (not every name), the card reasons, and ranks the same.
    expect(toListItem(ranked[0]).match).toEqual({ score: ranked[0].match.score, matched: { length: ranked[0].match.matched.length }, reasons: cardReasons(ranked[0].match) })
  })

  it('has the tie note in both languages', () => {
    expect(DICT.en['list.tieNote']).toBe('Same score: ordered by matched skills, then newest.')
    expect(DICT.ja['list.tieNote']).toMatch(/スキル/)
  })

  it('puts postings without pay last when sorting by pay', () => {
    const noPay: Job = { ...byId('demo-01'), id: 'x', salaryMin: null, salaryMax: null }
    const list = sortRanked([...ranked, { job: noPay, match: scoreJob(noPay, DEFAULT_PROFILE) }], 'pay')
    expect(list.at(-1)!.job.id).toBe('x')
  })

  it('filters the main list and leaves the saved and hidden lists whole', () => {
    const saved = new Set(['demo-05'])
    const hidden = new Set(['demo-01'])
    const all = visibleJobs(ranked, DEFAULT_LIST, saved, hidden)
    expect(all.map((r) => r.job.id)).not.toContain('demo-01')
    expect(all).toHaveLength(11)
    const strict = visibleJobs(ranked, { ...DEFAULT_LIST, remote: true, min: 65 }, saved, hidden)
    expect(strict.every((r) => r.job.remote && r.match.score >= 65)).toBe(true)
    // demo-05 scores under 65 but stays in the saved list whatever the filters.
    expect(visibleJobs(ranked, { ...DEFAULT_LIST, min: 80, view: 'saved' }, saved, hidden).map((r) => r.job.id)).toEqual(['demo-05'])
    expect(visibleJobs(ranked, { ...DEFAULT_LIST, remote: true, view: 'hidden' }, saved, hidden).map((r) => r.job.id)).toEqual(['demo-01'])
  })
})

describe('card reasons', () => {
  const m = (over: Partial<Pick<MatchResult, 'matched' | 'blockers' | 'location'>>) => ({ matched: [], blockers: [], location: 'other' as const, ...over })

  it('without a blocker: the matched skills (two at most), then where the job is', () => {
    expect(cardReasons(m({ matched: ['React', 'Next.js', 'AWS'], location: 'remote' }))).toEqual([
      { kind: 'skills', skills: ['React', 'Next.js'] },
      { kind: 'remote' },
    ])
    expect(cardReasons(m({ matched: ['Java'], location: 'local' }))).toEqual([{ kind: 'skills', skills: ['Java'] }, { kind: 'local' }])
    expect(cardReasons(m({ location: 'local' }))).toEqual([{ kind: 'local' }])
    expect(CARD_REASON_SKILLS).toBe(2)
  })

  it('a blocker comes first, then what still fits', () => {
    expect(cardReasons(m({ matched: ['SQL'], blockers: ['otherRole'], location: 'local' }))).toEqual([
      { kind: 'blocker', blocker: 'otherRole' },
      { kind: 'skills', skills: ['SQL'] },
    ])
    expect(cardReasons(m({ blockers: ['studentRole', 'pay'], location: 'local' }))).toEqual([
      { kind: 'blocker', blocker: 'studentRole' },
      { kind: 'blocker', blocker: 'pay' },
    ])
    // Remote but not open to remote is a location blocker, never "Remote OK".
    expect(cardReasons(m({ blockers: ['location'], location: 'remote' }))).toEqual([{ kind: 'blocker', blocker: 'location' }])
    expect(cardReasons(m({ location: 'other' }))).toEqual([])
  })

  it('withReasons keeps the full result and adds the same reasons the server list carries', () => {
    const r = withReasons(ranked[0])
    expect(r.job).toBe(ranked[0].job)
    expect(r.match).toMatchObject(ranked[0].match)
    expect(r.match.reasons).toEqual(toListItem(ranked[0]).match.reasons)
  })

  it('every demo card has one or two reasons, and a blocked one leads with its blocker', () => {
    for (const r of ranked) {
      const reasons = cardReasons(r.match)
      expect(reasons.length, r.job.id).toBeGreaterThanOrEqual(1)
      expect(reasons.length).toBeLessThanOrEqual(2)
      if (r.match.blockers.length) expect(reasons[0]).toEqual({ kind: 'blocker', blocker: r.match.blockers[0] })
    }
  })
})

describe('list rendered on the server', () => {
  it('keeps only the card fields and the score, and ranks the same as the full postings', () => {
    const items = ranked.map(toListItem)
    for (const item of items) {
      expect(Object.keys(item.job).sort()).toEqual(['company', 'id', 'location', 'postedAt', 'remote', 'salaryMax', 'salaryMin', 'source', 'title', 'url'])
      expect(item.job).not.toHaveProperty('description')
      expect(item.job).not.toHaveProperty('summary')
    }
    // Card fields plus at most two short reasons: well under half of the full postings.
    expect(JSON.stringify(items).length).toBeLessThan(JSON.stringify(ranked.map((r) => r.job)).length * 0.45)
    for (const sort of ['match', 'pay', 'newest'] as const) {
      const state = { ...DEFAULT_LIST, sort, remote: true }
      const ids = (list: { job: { id: string } }[]) => list.map((r) => r.job.id)
      expect(ids(visibleJobs(items, state, new Set(), new Set(['demo-02'])))).toEqual(ids(visibleJobs(ranked, state, new Set(), new Set(['demo-02']))))
    }
  })
})

describe('saved and hidden jobs', () => {
  const job = byId('demo-02')

  it('hides, unhides and survives bad storage', () => {
    const h = hideJob({}, job, '2026-12-15T00:00:00Z')
    expect(h[job.id]).toEqual({ title: job.title, company: job.company, at: '2026-12-15T00:00:00Z' })
    expect(parseHidden(JSON.stringify(h))).toEqual(h)
    expect(unhideJob(h, job.id)).toEqual({})
    expect(unhideJob(h, 'nope')).toBe(h)
    expect(parseHidden(null)).toEqual({})
    expect(parseHidden('{oops')).toEqual({})
    expect(parseHidden('[1]')).toEqual({})
    expect(parseHidden(JSON.stringify({ a: { title: 'T' }, b: { title: 3 }, c: null }))).toEqual({ a: { title: 'T', company: '', at: '' } })
  })

  it('save adds to the tracker; saving again removes it; later stages are never lost', () => {
    const saved = toggleSaved({}, job, 90, '2026-12-15T00:00:00Z')
    expect(isSaved(saved, job.id)).toBe(true)
    expect(saved[job.id].status).toBe('saved')
    expect(saved[job.id].score).toBe(90)
    expect(isSaved(toggleSaved(saved, job, 90), job.id)).toBe(false)
    const applied = setStatus({}, job, 'applied', 90)
    expect(toggleSaved(applied, job, 90)).toBe(applied)
  })
})

describe('onboarding', () => {
  it('is shown until done, and bad storage shows it again', () => {
    expect(parseOnboarding(null)).toEqual({ done: false })
    expect(parseOnboarding('{"done":true}')).toEqual({ done: true })
    expect(parseOnboarding('{"done":"yes"}')).toEqual({ done: false })
    expect(parseOnboarding('nope')).toEqual({ done: false })
  })

  it('has three steps', () => {
    expect(ONBOARDING_STEPS).toBe(3)
    expect(nextStep(0)).toBe(1)
    expect(nextStep(1)).toBe(2)
    expect(nextStep(2)).toBeNull()
    expect(prevStep(0)).toBe(0)
    expect(prevStep(2)).toBe(1)
  })

  it('tells the sample profile from an edited one', () => {
    expect(isSampleProfile(DEFAULT_PROFILE)).toBe(true)
    expect(isSampleProfile({ ...DEFAULT_PROFILE, skills: [...DEFAULT_PROFILE.skills].reverse() })).toBe(true)
    expect(isSampleProfile({ ...DEFAULT_PROFILE, headline: 'Me' })).toBe(true)
    expect(isSampleProfile({ ...DEFAULT_PROFILE, skills: ['Go'] })).toBe(false)
    expect(isSampleProfile({ ...DEFAULT_PROFILE, yearsExperience: 1 })).toBe(false)
    expect(isSampleProfile({ ...DEFAULT_PROFILE, minSalary: null })).toBe(false)
    expect(isSampleProfile({ ...DEFAULT_PROFILE, openToRemote: false })).toBe(false)
  })

  it('states the same apply line and bands as the code, in both languages', () => {
    expect(DICT.en['onb.band.apply'].startsWith(`${APPLY_THRESHOLD}`)).toBe(true)
    expect(DICT.ja['onb.band.apply'].startsWith(`${APPLY_THRESHOLD}`)).toBe(true)
    expect(DICT.en['onb.band.stretch'].startsWith(`${STRETCH_FLOOR}`)).toBe(true)
    expect(DICT.ja['onb.band.stretch'].startsWith(`${STRETCH_FLOOR}`)).toBe(true)
  })
})

describe('why this score', () => {
  const explain = (job: Job, profile = DEFAULT_PROFILE) => {
    const match = scoreJob(job, profile)
    return { match, why: reasons(job, match, profile), ups: improvements(job, match, profile) }
  }
  const keys = (r: { key: string }[]) => r.map((x) => x.key)

  it('reads a verdict from the apply line', () => {
    expect(verdict(APPLY_THRESHOLD)).toBe('apply')
    expect(verdict(APPLY_THRESHOLD - 1)).toBe('stretch')
    expect(verdict(STRETCH_FLOOR)).toBe('stretch')
    expect(verdict(STRETCH_FLOOR - 1)).toBe('skip')
    expect(verdict(0)).toBe('skip')
  })

  it('explains a strong local match in plain words', () => {
    const { match, why } = explain(byId('demo-02'))
    expect(keys(why)).toEqual(['why.skills', 'why.location.local', 'why.level.good', 'why.pay.good'])
    expect(why[0].vars).toEqual({ have: match.matched.length, asked: match.matched.length + match.missing.length })
    expect(why[0].tone).toBe('good')
  })

  it('names what would raise a score, largest gain first, and each gain is real', () => {
    const job = byId('demo-02')
    const { match, ups } = explain(job)
    expect(ups.length).toBeGreaterThan(0)
    for (let i = 1; i < ups.length; i++) expect(ups[i - 1].gain).toBeGreaterThanOrEqual(ups[i].gain)
    for (const u of ups) {
      expect(u.kind).toBe('skill')
      if (u.kind !== 'skill') continue
      expect(match.missing).toContain(u.skill)
      expect(scoreJob(job, { ...DEFAULT_PROFILE, skills: [...DEFAULT_PROFILE.skills, u.skill] }).score - match.score).toBe(u.gain)
    }
  })

  it('suggests settings that lift a blocker the visitor controls', () => {
    const remote = byId('demo-08')
    const off = { ...DEFAULT_PROFILE, openToRemote: false }
    const r = explain(remote, off)
    expect(keys(r.why)).toContain('why.location.remoteOff')
    expect(r.ups.find((u) => u.kind === 'setting' && u.setting === 'remote')?.gain).toBeGreaterThan(0)

    const senior = byId('demo-05')
    const notSenior = { ...DEFAULT_PROFILE, openToSenior: false, skills: [...DEFAULT_PROFILE.skills, 'Go', 'Kubernetes'] }
    expect(explain(senior, notSenior).ups.some((u) => u.kind === 'setting' && u.setting === 'senior')).toBe(true)

    const coop = byId('demo-04')
    const c = explain(coop)
    const pay = c.ups.find((u) => u.kind === 'setting' && u.setting === 'minSalary')
    expect(pay && pay.kind === 'setting' && pay.value).toBe(52000)
    expect(fixedBlockers(c.match)).toEqual(['studentRole'])
    expect(keys(c.why)).toEqual(expect.arrayContaining(['why.level.under', 'why.pay.low']))
  })

  it('covers postings with no skills, no pay, years asked, Japanese and places elsewhere', () => {
    const bare: Job = { ...byId('demo-02'), id: 'bare', title: 'Developer', description: 'Join us.', salaryMin: null, salaryMax: null, location: 'Toronto, ON', remote: false }
    const b = explain(bare)
    expect(keys(b.why)).toEqual(['why.skills.none', 'why.location.other', 'why.level.good', 'why.pay.unknown'])
    expect(fixedBlockers(b.match)).toEqual(['location'])
    expect(b.ups).toEqual([])

    const years: Job = { ...byId('demo-02'), id: 'yrs', description: 'Java and React. 6+ years of experience required.' }
    expect(keys(explain(years).why)).toContain('why.years')
    expect(keys(explain(byId('demo-06')).why)).toContain('why.japanese')

    const partial: Job = { ...byId('demo-02'), id: 'part', salaryMin: 70000, salaryMax: 90000 }
    expect(keys(explain(partial).why)).toContain('why.pay.partial')

    const few: Job = { ...byId('demo-02'), id: 'few', title: 'Developer', description: 'Go, Kubernetes, Terraform, GCP and Java.' }
    const f = explain(few)
    expect(f.why[0]).toMatchObject({ key: 'why.skills', tone: 'warn' })
    const mid: Job = { ...byId('demo-02'), id: 'mid', title: 'Developer', description: 'Java, Go, Kubernetes.' }
    expect(explain(mid).why[0].tone).toBe('info')
    expect(keys(explain(byId('demo-05')).why)).toContain('why.level.stretch')
    expect(keys(explain(byId('demo-08')).why)).toContain('why.location.remote')
  })

  it('has every reason key in the dictionary', () => {
    const all = ['why.skills', 'why.skills.none', 'why.location.local', 'why.location.remote', 'why.location.remoteOff', 'why.location.other', 'why.level.good', 'why.level.stretch', 'why.level.under', 'why.years', 'why.pay.good', 'why.pay.unknown', 'why.pay.partial', 'why.pay.low', 'why.japanese']
    for (const k of all) {
      expect(DICT.en).toHaveProperty([k])
      expect(DICT.ja).toHaveProperty([k])
    }
  })
})
