import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { DICT } from '@/lib/i18n-dict'
import { getJobs, jobsMode, matchesWhat, parseJobsQuery, sourceNote, type JobsQuery } from '@/lib/jobs'
import { BOARDS as CONFIGURED, type Board } from '@/lib/sources/boards'
import { DEMO_JOBS, searchDemo } from '@/lib/sources/demo'

const Q = (what = 'developer', refresh = false): JobsQuery => ({ what, where: 'Vancouver', refresh })
const DEMO = { DEMO_MODE: 'true' }
const BOARDS: Board[] = [
  { company: 'Maple', ats: 'greenhouse', slug: 'maple' },
  { company: 'Cedar', ats: 'ashby', slug: 'cedar' },
]
const GH = {
  jobs: [
    { id: 1, title: 'Full-Stack Developer', absolute_url: 'https://x/1', location: { name: 'Vancouver, BC' }, content: '&lt;p&gt;React and Java&lt;/p&gt;' },
    { id: 2, title: 'Account Executive', absolute_url: 'https://x/2', location: { name: 'Vancouver, BC' }, content: 'Sales' },
    { id: 3, title: 'Backend Engineer', absolute_url: 'https://x/3', location: { name: 'Berlin' }, content: 'Go' },
  ],
}
const ASHBY = { jobs: [{ id: 'a', title: 'Data Engineer', jobUrl: 'https://y/a', location: 'Canada Remote', isRemote: true, descriptionPlain: 'Python' }] }
const ADZUNA = { count: 1, results: [{ id: 9, title: 'React Developer', description: 'React', redirect_url: 'https://adzuna.ca/9', location: { display_name: 'Burnaby' } }] }

/** A fake network: answers by host, records every call. */
function fakeNet(fail: Partial<Record<'gh' | 'ashby' | 'adzuna', boolean>> = {}) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('greenhouse')) return fail.gh ? new Response('', { status: 500 }) : Response.json(GH)
    if (url.includes('ashbyhq')) return fail.ashby ? new Response('', { status: 500 }) : Response.json(ASHBY)
    if (url.includes('adzuna')) return fail.adzuna ? new Response('', { status: 500 }) : Response.json(ADZUNA)
    return new Response('', { status: 404 })
  })
  const calls = (host: string) => fn.mock.calls.filter((c) => String(c[0]).includes(host)).length
  return { fetchImpl: fn as unknown as typeof fetch, calls }
}
const tmp = () => mkdtempSync(join(tmpdir(), 'odj-'))

describe('jobsMode', () => {
  it('is live unless demo mode is forced (company boards need no key)', () => {
    expect(jobsMode({})).toBe('live')
    expect(jobsMode({ DEMO_MODE: 'true' })).toBe('demo')
    expect(jobsMode({ DEMO_MODE: '1', ADZUNA_APP_ID: 'a', ADZUNA_APP_KEY: 'b' })).toBe('demo')
  })
})

describe('sourceNote (sidebar data-source label)', () => {
  const KEYS = { ADZUNA_APP_ID: 'id', ADZUNA_APP_KEY: 'key' }

  it('names no provider in the demo, even with Adzuna keys set', () => {
    expect(sourceNote(DEMO)).toEqual({ kind: 'demo' })
    expect(sourceNote({ ...DEMO, ...KEYS })).toEqual({ kind: 'demo' })
  })

  it('names the configured job-board services in live mode, once each, and Adzuna only with keys', () => {
    expect(sourceNote({}, BOARDS)).toEqual({ kind: 'live', boards: ['Greenhouse', 'Ashby'], adzuna: false })
    expect(sourceNote({ ADZUNA_APP_ID: 'id' }, BOARDS)).toMatchObject({ adzuna: false })
    expect(sourceNote(KEYS, [...BOARDS, { company: 'Fir', ats: 'lever', slug: 'fir' }, BOARDS[0]])).toEqual({
      kind: 'live',
      boards: ['Greenhouse', 'Ashby', 'Lever'],
      adzuna: true,
    })
    expect(sourceNote({}, [])).toEqual({ kind: 'live', boards: [], adzuna: false })
  })

  it('matches data/companies.json today: Greenhouse and Ashby, no Lever', () => {
    expect(sourceNote({}, CONFIGURED)).toEqual({ kind: 'live', boards: ['Greenhouse', 'Ashby'], adzuna: false })
  })

  it('has an honest label in both languages that never mentions Adzuna', () => {
    expect(DICT.en['footer.demoJobs']).toBe('Sample jobs (fictional)')
    expect(DICT.ja['footer.demoJobs']).toBe('サンプル求人（架空）')
    expect(DICT.en['job.source.demo']).toMatch(/fictional/)
    expect(DICT.ja['job.source.demo']).toMatch(/架空/)
    for (const lang of ['en', 'ja'] as const) {
      expect(DICT[lang]['footer.demoJobs']).not.toMatch(/adzuna/i)
      expect(DICT[lang]['footer.boards']).toContain('{names}')
    }
  })
})

describe('parseJobsQuery', () => {
  it('applies defaults and limits', () => {
    expect(parseJobsQuery(new URLSearchParams())).toEqual({ what: 'developer', where: 'Vancouver', refresh: false })
    const q = parseJobsQuery(new URLSearchParams({ what: 'x'.repeat(300), where: '  ', refresh: '1' }))
    expect(q.what).toHaveLength(100)
    expect(q.where).toBe('Vancouver')
    expect(q.refresh).toBe(true)
  })

  it('treats "developer" as every software role and needs all other words', () => {
    const job = DEMO_JOBS[0]
    expect(matchesWhat(job, 'developer')).toBe(true)
    expect(matchesWhat(job, `${job.title.split(' ')[0]} no-such-word`)).toBe(false)
  })
})

describe('getJobs (demo)', () => {
  it('returns all demo jobs for the default query', async () => {
    const r = await getJobs(Q(), { env: DEMO })
    expect(r.mode).toBe('demo')
    expect(r.jobs).toHaveLength(DEMO_JOBS.length)
  })

  it('filters demo jobs by keywords', async () => {
    const r = await getJobs(Q('kubernetes'), { env: DEMO })
    expect(r.jobs.map((j) => j.id).sort()).toEqual(['demo-05', 'demo-09'])
    expect(searchDemo('no-such-skill')).toEqual([])
  })
})

describe('getJobs (live, network faked)', () => {
  it('uses the free company boards without any key and keeps Canadian software roles', async () => {
    const net = fakeNet()
    const r = await getJobs(Q(), { env: { JOBS_CACHE_DIR: tmp() }, fetchImpl: net.fetchImpl, boards: BOARDS })
    expect(r.mode).toBe('live')
    expect(r.fromCache).toBe(false)
    expect(r.jobs.map((j) => j.title).sort()).toEqual(['Data Engineer', 'Full-Stack Developer'])
    expect(r.sources?.adzuna.status).toBe('off')
    expect(net.calls('adzuna')).toBe(0)
  })

  it('answers from the cache for 24 hours, then fetches again', async () => {
    const env = { JOBS_CACHE_DIR: tmp() }
    const net = fakeNet()
    const t0 = new Date('2026-12-14T10:00:00Z')
    await getJobs(Q(), { env, fetchImpl: net.fetchImpl, boards: BOARDS, now: t0 })
    const again = await getJobs(Q(), { env, fetchImpl: net.fetchImpl, boards: BOARDS, now: new Date('2026-12-15T09:00:00Z') })
    expect(again.fromCache).toBe(true)
    expect(again.jobs).toHaveLength(2)
    expect(net.calls('greenhouse')).toBe(1)
    await getJobs(Q(), { env, fetchImpl: net.fetchImpl, boards: BOARDS, now: new Date('2026-12-15T10:30:00Z') })
    expect(net.calls('greenhouse')).toBe(2)
    await getJobs(Q('developer', true), { env, fetchImpl: net.fetchImpl, boards: BOARDS, now: new Date('2026-12-15T10:31:00Z') })
    expect(net.calls('greenhouse')).toBe(3) // "refresh" skips the cache
  })

  it('adds Adzuna when keys are set and stops at the monthly limit', async () => {
    const env = { JOBS_CACHE_DIR: tmp(), ADZUNA_APP_ID: 'a', ADZUNA_APP_KEY: 'b', ADZUNA_MONTHLY_LIMIT: '2' }
    const net = fakeNet()
    const day = (d: number) => new Date(Date.UTC(2026, 11, d, 12))
    const first = await getJobs(Q(), { env, fetchImpl: net.fetchImpl, boards: BOARDS, now: day(1) })
    expect(first.jobs.some((j) => j.source === 'adzuna')).toBe(true)
    expect(first.sources?.adzuna).toEqual({ status: 'ok', used: 1, limit: 2 })
    await getJobs(Q(), { env, fetchImpl: net.fetchImpl, boards: BOARDS, now: day(3) })
    const third = await getJobs(Q(), { env, fetchImpl: net.fetchImpl, boards: BOARDS, now: day(5) })
    expect(net.calls('adzuna')).toBe(2)
    expect(third.sources?.adzuna.status).toBe('quota')
    expect(third.jobs.some((j) => j.source === 'adzuna')).toBe(true) // last Adzuna jobs are kept
    // A new month resets the allowance.
    const jan = await getJobs(Q(), { env, fetchImpl: net.fetchImpl, boards: BOARDS, now: new Date('2027-01-02T12:00:00Z') })
    expect(jan.sources?.adzuna).toEqual({ status: 'ok', used: 1, limit: 2 })
  })

  it('reports failures, keeps the last good list, and counts failed Adzuna calls', async () => {
    const env = { JOBS_CACHE_DIR: tmp(), ADZUNA_APP_ID: 'a', ADZUNA_APP_KEY: 'b' }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const down = fakeNet({ gh: true, ashby: true, adzuna: true })
    const empty = await getJobs(Q(), { env, fetchImpl: down.fetchImpl, boards: BOARDS, now: new Date('2026-12-01T00:00:00Z') })
    expect(empty.error).toBe('upstream')
    expect(empty.sources?.adzuna).toMatchObject({ status: 'error', used: 1 })

    const partial = await getJobs(Q(), { env, fetchImpl: fakeNet({ ashby: true }).fetchImpl, boards: BOARDS, now: new Date('2026-12-02T00:00:00Z') })
    expect(partial.sources?.boards.failed).toEqual(['Cedar'])
    expect(partial.jobs.length).toBeGreaterThan(0)

    const stale = await getJobs(Q(), { env, fetchImpl: down.fetchImpl, boards: BOARDS, now: new Date('2026-12-04T00:00:00Z') })
    expect(stale.error).toBeUndefined()
    expect(stale.fromCache).toBe(true)
    expect(stale.jobs).toEqual(partial.jobs)
    spy.mockRestore()
  })
})

describe('demo data', () => {
  it('is clearly fictional and complete', () => {
    for (const j of DEMO_JOBS) {
      expect(j.company).toMatch(/\(fictional\)$/)
      expect(j.url).toMatch(/^https:\/\/example\.com\//)
      expect(j.summary?.en.length).toBeGreaterThan(20)
      expect(j.summary?.ja.length).toBeGreaterThan(10)
    }
    expect(new Set(DEMO_JOBS.map((j) => j.id)).size).toBe(DEMO_JOBS.length)
  })
})
