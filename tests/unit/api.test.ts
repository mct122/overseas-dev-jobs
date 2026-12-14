import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST as analyze } from '@/app/api/analyze/route'
import { GET as jobs } from '@/app/api/jobs/route'
import { DEMO_JOBS } from '@/lib/sources/demo'

vi.mock('next/server', () => ({ connection: async () => {} }))
const { GET: config } = await import('@/app/api/config/route')

afterEach(() => vi.unstubAllEnvs())

describe('API routes (demo mode)', () => {
  it('GET /api/jobs returns demo jobs', async () => {
    vi.stubEnv('DEMO_MODE', 'true')
    const res = await jobs(new Request('http://x/api/jobs?what=react'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.mode).toBe('demo')
    expect(body.jobs.length).toBeGreaterThan(0)
  })

  it('GET /api/config reports modes without secrets', async () => {
    vi.stubEnv('DEMO_MODE', 'true')
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-secret')
    const body = await (await config()).json()
    expect(body).toEqual({ jobs: 'demo', analysis: 'demo' })
    expect(JSON.stringify(body)).not.toContain('sk-secret')
  })

  it('POST /api/analyze answers in demo mode and validates input', async () => {
    vi.stubEnv('DEMO_MODE', 'true')
    const ok = await analyze(new Request('http://x', { method: 'POST', body: JSON.stringify({ job: DEMO_JOBS[1], lang: 'ja' }) }))
    expect(ok.status).toBe(200)
    expect((await ok.json()).analysis.summary).toBe(DEMO_JOBS[1].summary!.ja)
    expect((await analyze(new Request('http://x', { method: 'POST', body: '{' }))).status).toBe(400)
    expect((await analyze(new Request('http://x', { method: 'POST', body: '{}' }))).status).toBe(400)
  })
})

describe('API routes (live mode, upstream faked)', () => {
  it('GET /api/jobs calls Adzuna with the query and normalises the reply', async () => {
    vi.stubEnv('DEMO_MODE', '')
    vi.stubEnv('ADZUNA_APP_ID', 'id')
    vi.stubEnv('ADZUNA_APP_KEY', 'key')
    vi.stubEnv('JOBS_CACHE_DIR', mkdtempSync(join(tmpdir(), 'odj-api-')))
    const fetchMock = vi.fn(async (u: RequestInfo | URL) =>
      String(u).includes('adzuna')
        ? Response.json({ count: 1, results: [{ id: 9, title: 'React Dev', description: 'React', redirect_url: 'https://adzuna.ca/9', location: { display_name: 'Vancouver' } }] })
        : Response.json({ jobs: [] }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const res = await jobs(new Request('http://x/api/jobs?what=react&where=Burnaby'))
    const body = await res.json()
    expect(body.mode).toBe('live')
    expect(body.jobs[0]).toMatchObject({ id: 'adzuna-9', source: 'adzuna', title: 'React Dev' })
    expect(body.sources.adzuna).toMatchObject({ status: 'ok', used: 1, limit: 25 })
    const adzunaCall = fetchMock.mock.calls.map((c) => String(c[0])).find((u) => u.includes('adzuna'))!
    expect(new URL(adzunaCall).searchParams.get('where')).toBe('Burnaby')
    vi.unstubAllGlobals()
  })

  it('GET /api/jobs answers 502 when every source fails', async () => {
    vi.stubEnv('DEMO_MODE', '')
    vi.stubEnv('JOBS_CACHE_DIR', mkdtempSync(join(tmpdir(), 'odj-api-')))
    vi.stubEnv('ADZUNA_APP_ID', 'id')
    vi.stubEnv('ADZUNA_APP_KEY', 'key')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })))
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await jobs(new Request('http://x/api/jobs'))
    expect(res.status).toBe(502)
    spy.mockRestore()
    vi.unstubAllGlobals()
  })
})
