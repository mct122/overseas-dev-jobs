import { describe, expect, it, vi } from 'vitest'
import { AdzunaError, buildAdzunaUrl, cleanText, fetchAdzuna, normalizeAdzuna } from '@/lib/sources/adzuna'

const raw = {
  id: '4711',
  title: '<strong>Full Stack</strong> Developer',
  description: 'Build &amp; ship React apps. Remote friendly.',
  created: '2026-12-10T10:00:00Z',
  redirect_url: 'https://www.adzuna.ca/land/ad/4711',
  company: { display_name: 'Acme &amp; Co' },
  location: { display_name: 'Vancouver, British Columbia', area: ['Canada', 'British Columbia', 'Vancouver'] },
  salary_min: 90000.4,
  salary_max: 110000,
  salary_is_predicted: '1',
  contract_time: 'full_time',
}

describe('buildAdzunaUrl', () => {
  it('builds a Canada search URL with clamped paging', () => {
    const url = new URL(buildAdzunaUrl({ what: 'react developer', where: 'Vancouver', page: 99, resultsPerPage: 500 }, 'id', 'key'))
    expect(url.origin + url.pathname).toBe('https://api.adzuna.com/v1/api/jobs/ca/search/10')
    expect(url.searchParams.get('results_per_page')).toBe('50')
    expect(url.searchParams.get('what')).toBe('react developer')
    expect(url.searchParams.get('where')).toBe('Vancouver')
    expect(url.searchParams.get('category')).toBe('it-jobs')
    expect(url.searchParams.get('app_key')).toBe('key')
  })
})

describe('normalizeAdzuna', () => {
  it('maps fields and strips markup', () => {
    const job = normalizeAdzuna(raw)!
    expect(job).toMatchObject({
      id: 'adzuna-4711',
      source: 'adzuna',
      title: 'Full Stack Developer',
      company: 'Acme & Co',
      location: 'Vancouver, British Columbia',
      remote: true,
      salaryMin: 90000,
      salaryMax: 110000,
      salaryPredicted: true,
      contractType: 'full_time',
    })
    expect(job.description).toBe('Build & ship React apps. Remote friendly.')
  })

  it('rejects incomplete records and fills safe defaults', () => {
    expect(normalizeAdzuna({ title: 'x' })).toBeNull()
    const job = normalizeAdzuna({ id: 1, title: 'Dev', redirect_url: 'https://a' })!
    expect(job.company).toBe('Unknown company')
    expect(job.location).toBe('Canada')
    expect(job.salaryMin).toBeNull()
    expect(job.salaryPredicted).toBe(false)
  })

  it('cleans entities', () => {
    expect(cleanText('a&nbsp;&lt;b&gt;&#39;c&quot;')).toBe('a <b>\'c"')
    expect(cleanText(undefined)).toBe('')
  })
})

describe('fetchAdzuna', () => {
  it('returns normalized, de-duplicated jobs', async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({ count: 3, results: [raw, { ...raw, id: '4712' }, { id: 'bad' }] }),
    ) as unknown as typeof fetch
    const { jobs, total } = await fetchAdzuna({ what: 'dev', where: 'Vancouver' }, { appId: 'a', appKey: 'b' }, fetchImpl)
    expect(jobs).toHaveLength(1)
    expect(total).toBe(3)
  })

  it('throws on HTTP errors', async () => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 401 })) as unknown as typeof fetch
    await expect(fetchAdzuna({ what: 'dev', where: 'x' }, { appId: 'a', appKey: 'b' }, fetchImpl)).rejects.toBeInstanceOf(AdzunaError)
  })
})
