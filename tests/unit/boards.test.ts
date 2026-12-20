import { describe, expect, it, vi } from 'vitest'
import {
  BOARDS,
  boardUrl,
  fetchBoards,
  htmlToText,
  keepForSearch,
  normalizeAshby,
  normalizeBoard,
  normalizeGreenhouse,
  normalizeLever,
  type Board,
} from '@/lib/sources/boards'

const gh: Board = { company: 'Maple', ats: 'greenhouse', slug: 'maple' }
const lv: Board = { company: 'Cedar', ats: 'lever', slug: 'cedar' }
const ab: Board = { company: 'Spruce', ats: 'ashby', slug: 'spruce' }

describe('company list', () => {
  it('has unique, valid boards', () => {
    expect(BOARDS.length).toBeGreaterThan(5)
    for (const b of BOARDS) expect(['greenhouse', 'lever', 'ashby']).toContain(b.ats)
    expect(new Set(BOARDS.map((b) => `${b.ats}/${b.slug}`)).size).toBe(BOARDS.length)
  })

  it('builds the public API URL for each provider', () => {
    expect(boardUrl(gh)).toBe('https://boards-api.greenhouse.io/v1/boards/maple/jobs?content=true')
    expect(boardUrl(lv)).toBe('https://api.lever.co/v0/postings/cedar?mode=json')
    expect(boardUrl(ab)).toBe('https://api.ashbyhq.com/posting-api/job-board/spruce')
  })
})

describe('htmlToText', () => {
  it('unescapes Greenhouse content and keeps line breaks and bullets', () => {
    const escaped = '&lt;p&gt;Build &amp;amp; ship&lt;/p&gt;&lt;ul&gt;&lt;li&gt;React&lt;/li&gt;&lt;li&gt;Java&lt;/li&gt;&lt;/ul&gt;'
    expect(htmlToText(escaped)).toBe('Build & ship\n• React\n• Java')
    expect(htmlToText('<p>A&nbsp;B</p><br/>C')).toBe('A B\n\nC')
    expect(htmlToText(undefined)).toBe('')
  })

  it('never leaves markup behind', () => {
    expect(htmlToText('&lt;script&gt;alert(1)&lt;/script&gt;Hi')).not.toMatch(/[<>]/)
  })
})

describe('normalisers', () => {
  it('reads Greenhouse jobs', () => {
    const j = normalizeGreenhouse(
      { id: 7, title: 'Developer', absolute_url: 'https://gh/7', location: { name: 'Vancouver, BC (Remote)' }, content: '&lt;p&gt;Go&lt;/p&gt;', updated_at: '2026-12-01T10:00:00-08:00' },
      gh,
    )
    expect(j).toMatchObject({ id: 'greenhouse-maple-7', source: 'greenhouse', company: 'Maple', remote: true, description: 'Go', postedAt: '2026-12-01T18:00:00.000Z' })
    expect(normalizeGreenhouse({ id: 1, title: 'x' }, gh)).toBeNull()
  })

  it('reads Lever jobs, joining all text blocks', () => {
    const j = normalizeLever(
      {
        id: 'abc',
        text: 'Platform Engineer',
        hostedUrl: 'https://lever/abc',
        createdAt: 1797000000000,
        workplaceType: 'remote',
        categories: { location: 'Vancouver', allLocations: ['Vancouver', 'Toronto'], commitment: 'Full-time' },
        descriptionPlain: 'Intro',
        lists: [{ text: 'You have', content: '<li>Kubernetes</li>' }],
        additionalPlain: 'Benefits',
      },
      lv,
    )
    expect(j).toMatchObject({ source: 'lever', location: 'Vancouver; Toronto', remote: true, contractType: 'Full-time' })
    expect(j?.description).toBe('Intro\n\nYou have\n• Kubernetes\n\nBenefits')
  })

  it('reads Ashby jobs and skips unlisted ones', () => {
    const raw = { id: 'z', title: 'Data Engineer', jobUrl: 'https://ashby/z', location: 'Vancouver', secondaryLocations: [{ location: 'Toronto' }], isRemote: false, descriptionPlain: 'SQL', employmentType: 'FullTime', publishedAt: '2026-12-02T00:00:00Z' }
    expect(normalizeAshby(raw, ab)).toMatchObject({ id: 'ashby-spruce-z', location: 'Vancouver; Toronto', remote: false, contractType: 'FullTime' })
    expect(normalizeAshby({ ...raw, isListed: false }, ab)).toBeNull()
  })

  it('reads the pay range written in the posting, on every board', () => {
    const range = 'The base pay range for this role in Canada is $110,000 - $135,000 CAD.'
    const g = normalizeGreenhouse({ id: 8, title: 'Developer', absolute_url: 'https://gh/8', content: `&lt;p&gt;${range}&lt;/p&gt;` }, gh)
    const l = normalizeLever({ id: 'p', text: 'Developer', hostedUrl: 'https://lever/p', additionalPlain: range }, lv)
    const a = normalizeAshby({ id: 'q', title: 'Developer', jobUrl: 'https://ashby/q', descriptionHtml: `<p>${range}</p>` }, ab)
    for (const j of [g, l, a]) expect(j).toMatchObject({ salaryMin: 110_000, salaryMax: 135_000, salaryPredicted: false })
    expect(normalizeAshby({ id: 'r', title: 'Developer', jobUrl: 'https://ashby/r', descriptionPlain: 'No pay listed.' }, ab)).toMatchObject({ salaryMin: null, salaryMax: null })
  })

  it('accepts both list shapes and ignores junk', () => {
    expect(normalizeBoard([{ id: 'a', text: 'Dev', hostedUrl: 'https://l' }, null, 3], lv)).toHaveLength(1)
    expect(normalizeBoard({ jobs: [{ id: 1, title: 'Dev', absolute_url: 'https://g' }] }, gh)).toHaveLength(1)
    expect(normalizeBoard({ unexpected: true }, ab)).toEqual([])
  })
})

describe('keepForSearch', () => {
  const job = (title: string, location: string) => normalizeAshby({ id: '1', title, jobUrl: 'https://a', location }, ab)!
  it.each([
    ['Software Engineer', 'Vancouver, British Columbia, Canada', true],
    ['Senior Full Stack Engineer', 'Canada Remote', true],
    ['Backend Developer', 'Burnaby, BC', true],
    ['Software Engineer', 'Boston, Massachusetts', false],
    ['Senior Accountant', 'Canada Remote', false],
  ])('%s in %s -> %s', (title, location, keep) => {
    expect(keepForSearch(job(title, location))).toBe(keep)
  })
})

describe('fetchBoards', () => {
  it('keeps going when one board fails and names it', async () => {
    const fetchImpl = vi.fn(async (u: RequestInfo | URL) =>
      String(u).includes('greenhouse')
        ? Response.json({ jobs: [{ id: 1, title: 'Developer', absolute_url: 'https://g/1', location: { name: 'Vancouver' } }] })
        : new Response('', { status: 404 }),
    ) as unknown as typeof fetch
    const r = await fetchBoards([gh, lv], fetchImpl)
    expect(r.jobs).toHaveLength(1)
    expect(r.failed).toEqual(['Cedar'])
  })
})
