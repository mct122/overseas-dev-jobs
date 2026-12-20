import companies from '@/data/companies.json'
import { salaryFromText } from '../pay-text'
import type { Job } from '../types'

// ============================================================
// Company job boards: the public, key-free APIs that Greenhouse, Lever and
// Ashby provide so employers can show their openings on any site.
//   Greenhouse: https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true
//   Lever:      https://api.lever.co/v0/postings/{slug}?mode=json
//   Ashby:      https://api.ashbyhq.com/posting-api/job-board/{slug}
// Free and unlimited for reasonable use, so this is the default live source.
// Add or remove companies in data/companies.json.
// ============================================================

export type BoardAts = 'greenhouse' | 'lever' | 'ashby'
export type Board = { company: string; ats: BoardAts; slug: string }

export const BOARDS: Board[] = companies as Board[]

export function boardUrl(b: Board): string {
  const slug = encodeURIComponent(b.slug)
  if (b.ats === 'greenhouse') return `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`
  if (b.ats === 'lever') return `https://api.lever.co/v0/postings/${slug}?mode=json`
  return `https://api.ashbyhq.com/posting-api/job-board/${slug}`
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", '#039': "'" }
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|nbsp|#0?39);/g, (_, k: string) => ENTITIES[k])

/** HTML (possibly entity-escaped, as Greenhouse sends it) to plain text with line breaks. */
export function htmlToText(html: string | undefined | null): string {
  if (!html) return ''
  let s = html
  // Greenhouse escapes the whole HTML body once; unescape until no tags hide in entities.
  for (let i = 0; i < 2 && /&lt;\/?[a-z]/i.test(s); i++) s = decode(s)
  s = s
    .replace(/<\s*(br|\/p|\/li|\/h[1-6]|\/div)\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]*>/g, '')
  return decode(s)
    .replace(/[ \t\f\v ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Metro Vancouver, BC, or anywhere in Canada (including "Canada Remote"). */
export const CANADA = /vancouver|burnaby|richmond|surrey|coquitlam|british columbia|\bB\.?C\.?(?=$|[\s,;)])|canad/i
/** Software roles. Other roles at the same companies are left out. */
export const TECH_TITLE =
  /engineer|developer|software|programmer|devops|\bsre\b|data|machine learning|\bml\b|\bai\b|architect|full[- ]?stack|front[- ]?end|back[- ]?end|\bqa\b|\btest|technical|product manager|solutions|platform|security|cloud/i

const REMOTE = /\bremote\b/i
const iso = (v: unknown) => {
  const d = new Date(typeof v === 'number' || typeof v === 'string' ? v : NaN)
  return Number.isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString()
}
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

type Raw = Record<string, unknown>

/** The pay range written in the posting (BC requires one in public job ads), or none. */
const posted = (description: string) => salaryFromText(description) ?? { salaryMin: null, salaryMax: null }

export function normalizeGreenhouse(raw: Raw, b: Board): Job | null {
  const title = text(raw.title)
  const url = text(raw.absolute_url)
  if (raw.id === undefined || !title || !url) return null
  const location = text((raw.location as Raw | undefined)?.name) || 'Not stated'
  const description = htmlToText(raw.content as string)
  return {
    id: `greenhouse-${b.slug}-${raw.id}`,
    source: 'greenhouse',
    title,
    company: b.company,
    location,
    remote: REMOTE.test(`${title} ${location}`),
    description,
    url,
    ...posted(description),
    salaryPredicted: false,
    contractType: null,
    postedAt: iso(raw.first_published ?? raw.updated_at),
  }
}

export function normalizeLever(raw: Raw, b: Board): Job | null {
  const title = text(raw.text)
  const url = text(raw.hostedUrl)
  if (!raw.id || !title || !url) return null
  const cat = (raw.categories ?? {}) as Raw
  const all = Array.isArray(cat.allLocations) ? (cat.allLocations as unknown[]).map(text).filter(Boolean) : []
  const location = all.length ? all.join('; ') : text(cat.location) || 'Not stated'
  const lists = Array.isArray(raw.lists)
    ? (raw.lists as Raw[]).map((l) => `${text(l.text)}\n${htmlToText(l.content as string)}`).join('\n\n')
    : ''
  const description = [text(raw.descriptionPlain), lists, text(raw.additionalPlain)].filter(Boolean).join('\n\n')
  return {
    id: `lever-${b.slug}-${raw.id}`,
    source: 'lever',
    title,
    company: b.company,
    location,
    remote: text(raw.workplaceType).toLowerCase() === 'remote' || REMOTE.test(location),
    description,
    url,
    ...posted(description),
    salaryPredicted: false,
    contractType: text(cat.commitment) || null,
    postedAt: iso(raw.createdAt),
  }
}

export function normalizeAshby(raw: Raw, b: Board): Job | null {
  const title = text(raw.title)
  const url = text(raw.jobUrl)
  if (!raw.id || !title || !url || raw.isListed === false) return null
  const secondary = Array.isArray(raw.secondaryLocations) ? (raw.secondaryLocations as Raw[]).map((l) => text(l.location)) : []
  const location = [text(raw.location), ...secondary].filter(Boolean).join('; ') || 'Not stated'
  const description = text(raw.descriptionPlain) || htmlToText(raw.descriptionHtml as string)
  return {
    id: `ashby-${b.slug}-${raw.id}`,
    source: 'ashby',
    title,
    company: b.company,
    location,
    remote: raw.isRemote === true || text(raw.workplaceType).toLowerCase() === 'remote',
    description,
    url,
    ...posted(description),
    salaryPredicted: false,
    contractType: text(raw.employmentType) || null,
    postedAt: iso(raw.publishedAt),
  }
}

export function normalizeBoard(data: unknown, b: Board): Job[] {
  const list: unknown[] = Array.isArray(data) ? data : Array.isArray((data as Raw | null)?.jobs) ? ((data as Raw).jobs as unknown[]) : []
  const fn = b.ats === 'greenhouse' ? normalizeGreenhouse : b.ats === 'lever' ? normalizeLever : normalizeAshby
  return list.map((r) => (r && typeof r === 'object' ? fn(r as Raw, b) : null)).filter((j): j is Job => j !== null)
}

/** Keeps software roles located in Canada (Vancouver area, BC, or Canada-wide remote). */
export function keepForSearch(job: Job): boolean {
  return CANADA.test(job.location) && TECH_TITLE.test(job.title)
}

/** Fetches every board; one failing board never fails the whole search. */
export async function fetchBoards(
  boards: Board[] = BOARDS,
  fetchImpl: typeof fetch = fetch,
): Promise<{ jobs: Job[]; failed: string[] }> {
  const results = await Promise.all(
    boards.map(async (b) => {
      try {
        const res = await fetchImpl(boardUrl(b), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) })
        if (!res.ok) throw new Error(String(res.status))
        return { b, jobs: normalizeBoard(await res.json(), b).filter(keepForSearch) }
      } catch {
        return { b, jobs: null }
      }
    }),
  )
  return {
    jobs: results.flatMap((r) => r.jobs ?? []),
    failed: results.filter((r) => r.jobs === null).map((r) => r.b.company),
  }
}
