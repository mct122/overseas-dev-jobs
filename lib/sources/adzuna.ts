import type { Job } from '../types'

// ============================================================
// Adzuna Jobs API (Canada). https://developer.adzuna.com/
// Terms: every listing we show carries an "Adzuna" attribution link
// (see components/adzuna-badge.tsx). Optional: a new free account allows only
// 25 calls a month (paid plans start at GBP 8/month as of Dec 2026), so
// lib/jobs.ts caches results and stops at ADZUNA_MONTHLY_LIMIT.
// ============================================================

export const ADZUNA_BASE = 'https://api.adzuna.com/v1/api/jobs/ca/search'

export type AdzunaQuery = {
  what: string
  where: string
  page?: number
  resultsPerPage?: number
  maxDaysOld?: number
}

export type AdzunaRaw = {
  id?: string | number
  title?: string
  description?: string
  created?: string
  redirect_url?: string
  company?: { display_name?: string }
  location?: { display_name?: string; area?: string[] }
  salary_min?: number
  salary_max?: number
  salary_is_predicted?: string | number
  contract_time?: string
  contract_type?: string
}

export function buildAdzunaUrl(q: AdzunaQuery, appId: string, appKey: string): string {
  const page = Math.max(1, Math.min(10, Math.floor(q.page ?? 1)))
  const params = new URLSearchParams({
    app_id: appId,
    app_key: appKey,
    results_per_page: String(Math.max(1, Math.min(50, q.resultsPerPage ?? 30))),
    what: q.what,
    where: q.where,
    category: 'it-jobs',
    sort_by: 'date',
    max_days_old: String(q.maxDaysOld ?? 30),
    'content-type': 'application/json',
  })
  return `${ADZUNA_BASE}/${page}?${params}`
}

const decodeEntities = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')

/** Adzuna wraps search hits in <strong> and sends HTML entities. */
export function cleanText(s: string | undefined): string {
  if (!s) return ''
  return decodeEntities(s.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
}

const REMOTE = /\bremote\b|work from home|télétravail/i

export function normalizeAdzuna(raw: AdzunaRaw): Job | null {
  if (raw.id === undefined || !raw.title || !raw.redirect_url) return null
  const title = cleanText(raw.title)
  const description = cleanText(raw.description)
  const location = cleanText(raw.location?.display_name) || 'Canada'
  const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : null)
  return {
    id: `adzuna-${raw.id}`,
    source: 'adzuna',
    title,
    company: cleanText(raw.company?.display_name) || 'Unknown company',
    location,
    remote: REMOTE.test(`${title} ${location} ${description}`),
    description,
    url: raw.redirect_url,
    salaryMin: num(raw.salary_min),
    salaryMax: num(raw.salary_max),
    salaryPredicted: String(raw.salary_is_predicted) === '1',
    contractType: raw.contract_time ?? raw.contract_type ?? null,
    postedAt: raw.created ?? new Date(0).toISOString(),
  }
}

export class AdzunaError extends Error {
  constructor(readonly status: number) {
    super(`Adzuna request failed (${status})`)
  }
}

export async function fetchAdzuna(
  q: AdzunaQuery,
  creds: { appId: string; appKey: string },
  fetchImpl: typeof fetch = fetch,
): Promise<{ jobs: Job[]; total: number }> {
  const res = await fetchImpl(buildAdzunaUrl(q, creds.appId, creds.appKey), {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) throw new AdzunaError(res.status)
  const data = (await res.json()) as { results?: AdzunaRaw[]; count?: number }
  const jobs = (data.results ?? []).map(normalizeAdzuna).filter((j): j is Job => j !== null)
  // The same ad is sometimes listed twice under different ids.
  const seen = new Set<string>()
  const unique = jobs.filter((j) => {
    const key = `${j.title}|${j.company}|${j.location}`.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return { jobs: unique, total: typeof data.count === 'number' ? data.count : unique.length }
}
