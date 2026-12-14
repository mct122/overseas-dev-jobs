import { parseProfile } from './profile'
import { isLang, type Lang } from './i18n-core'
import { JOB_SOURCES, type Job, type JobSource, type Profile } from './types'

// Input checks for POST /api/analyze. The job comes from the browser, so
// every field is re-typed and clipped before it reaches the model.

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : null)

export function parseJob(v: unknown): Job | null {
  if (!v || typeof v !== 'object') return null
  const j = v as Record<string, unknown>
  const title = str(j.title, 300).trim()
  const description = str(j.description, 12000).trim()
  if (!title || !description) return null
  const summary = j.summary as Record<string, unknown> | undefined
  return {
    id: str(j.id, 100) || 'unknown',
    source: JOB_SOURCES.includes(j.source as JobSource) ? (j.source as JobSource) : 'demo',
    title,
    company: str(j.company, 200),
    location: str(j.location, 200),
    remote: j.remote === true,
    description,
    url: str(j.url, 2000),
    salaryMin: num(j.salaryMin),
    salaryMax: num(j.salaryMax),
    salaryPredicted: j.salaryPredicted === true,
    contractType: typeof j.contractType === 'string' ? j.contractType.slice(0, 40) : null,
    postedAt: str(j.postedAt, 40),
    summary:
      summary && typeof summary.en === 'string' && typeof summary.ja === 'string'
        ? { en: summary.en.slice(0, 800), ja: summary.ja.slice(0, 800) }
        : undefined,
  }
}

export function parseAnalyzeBody(body: unknown): { job: Job; profile: Profile; lang: Lang } | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const job = parseJob(b.job)
  if (!job) return null
  return {
    job,
    profile: parseProfile(b.profile ? JSON.stringify(b.profile) : null),
    lang: isLang(b.lang) ? b.lang : 'en',
  }
}
