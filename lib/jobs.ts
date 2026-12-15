import { adzunaLimit, cacheDir, cacheHours, isFresh, readCache, readUsage, recordCall, writeCache } from './cache'
import { AdzunaError, fetchAdzuna } from './sources/adzuna'
import { BOARDS, fetchBoards, type Board } from './sources/boards'
import { searchDemo } from './sources/demo'
import type { Job } from './types'

type Env = Record<string, string | undefined>

export type JobsMode = 'live' | 'demo'

/**
 * Live data unless demo mode is forced. Company job boards need no key, so
 * live mode works without any setup; Adzuna is added when its keys are set.
 */
export function jobsMode(env: Env): JobsMode {
  return env.DEMO_MODE === 'true' || env.DEMO_MODE === '1' ? 'demo' : 'live'
}

const ATS_NAMES: Record<Board['ats'], string> = { greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby' }

/**
 * What the sidebar says about where the jobs come from. The demo shows only
 * fictional postings, so it names no provider. Live mode names the job-board
 * services actually configured in data/companies.json, and Adzuna (whose terms
 * ask for an attribution link) only when its keys are set.
 */
export type SourceNote = { kind: 'demo' } | { kind: 'live'; boards: string[]; adzuna: boolean }

export function sourceNote(env: Env, boards: Board[] = BOARDS): SourceNote {
  if (jobsMode(env) === 'demo') return { kind: 'demo' }
  const names = [...new Set(boards.map((b) => ATS_NAMES[b.ats]))]
  return { kind: 'live', boards: names, adzuna: Boolean(env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY) }
}

export type JobsQuery = { what: string; where: string; refresh: boolean }

export function parseJobsQuery(params: URLSearchParams): JobsQuery {
  const clip = (v: string | null, fallback: string) => (v ?? fallback).trim().slice(0, 100) || fallback
  return {
    what: clip(params.get('what'), 'developer'),
    where: clip(params.get('where'), 'Vancouver'),
    refresh: params.get('refresh') === '1',
  }
}

export type AdzunaStatus = 'ok' | 'off' | 'quota' | 'error'

export type JobsResponse = {
  mode: JobsMode
  query: JobsQuery
  jobs: Job[]
  total: number
  /** When the jobs were fetched from the sources (ISO time). */
  fetchedAt?: string
  /** True when the answer came from the local cache, without any API call. */
  fromCache?: boolean
  sources?: {
    boards: { companies: number; failed: string[] }
    adzuna: { status: AdzunaStatus; used: number; limit: number }
  }
  error?: 'upstream'
}

/** All search words must appear; the default word "developer" means "every software role". */
export function matchesWhat(job: Job, what: string): boolean {
  const terms = what.toLowerCase() === 'developer' ? [] : what.toLowerCase().split(/\s+/).filter(Boolean)
  const hay = `${job.title} ${job.company} ${job.description}`.toLowerCase()
  return terms.every((t) => hay.includes(t))
}

const dedupe = (jobs: Job[]) => {
  const seen = new Set<string>()
  return jobs.filter((j) => {
    const key = `${j.title}|${j.company}`.toLowerCase().replace(/\s+/g, ' ')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

type Options = { env?: Env; fetchImpl?: typeof fetch; boards?: Board[]; now?: Date }

/** The demo answer: a fixed Vancouver sample, so "where" is not applied. Synchronous, so pages can render it at build time. */
export function demoJobs(query: JobsQuery): JobsResponse {
  const jobs = searchDemo(query.what.toLowerCase() === 'developer' ? '' : query.what)
  return { mode: 'demo', query, jobs, total: jobs.length }
}

export async function getJobs(query: JobsQuery, options: Options = {}): Promise<JobsResponse> {
  if (jobsMode(options.env ?? process.env) === 'demo') return demoJobs(query)
  const { env = process.env, fetchImpl = fetch, boards = BOARDS, now = new Date() } = options

  const dir = cacheDir(env)
  const key = `jobs-${query.what}-${query.where}`
  type Stored = Omit<JobsResponse, 'mode' | 'query' | 'fromCache'>
  const cached = await readCache<Stored>(dir, key)
  if (cached && !query.refresh && isFresh(cached.savedAt, cacheHours(env), now)) {
    return { mode: 'live', query, ...cached.data, fromCache: true }
  }

  // 1) Company boards: free, so always asked.
  const board = await fetchBoards(boards, fetchImpl)
  const boardJobs = board.jobs.filter((j) => matchesWhat(j, query.what))

  // 2) Adzuna: only with keys, and never past the monthly allowance.
  const limit = adzunaLimit(env)
  let usage = await readUsage(dir, now)
  let adzunaStatus: AdzunaStatus = 'off'
  let adzunaJobs: Job[] = []
  if (env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY) {
    if (usage.calls >= limit) {
      adzunaStatus = 'quota'
    } else {
      usage = await recordCall(dir, now) // counted even if it fails: Adzuna counts it too
      try {
        const r = await fetchAdzuna(
          { what: query.what, where: query.where, resultsPerPage: 50 },
          { appId: env.ADZUNA_APP_ID, appKey: env.ADZUNA_APP_KEY },
          fetchImpl,
        )
        adzunaJobs = r.jobs
        adzunaStatus = 'ok'
      } catch (error) {
        console.error('[getJobs] Adzuna', error instanceof AdzunaError ? error.message : error)
        adzunaStatus = 'error'
      }
    }
  }

  const sources = {
    boards: { companies: boards.length, failed: board.failed },
    adzuna: { status: adzunaStatus, used: usage.calls, limit },
  }
  const everythingFailed = board.failed.length === boards.length && adzunaStatus !== 'ok'
  if (everythingFailed) {
    // Keep showing the last good list rather than an empty page.
    if (cached) return { mode: 'live', query, ...cached.data, sources, fromCache: true }
    return { mode: 'live', query, jobs: [], total: 0, sources, error: 'upstream' }
  }

  // Out of Adzuna calls: keep the Adzuna jobs from the last successful fetch.
  if (adzunaStatus !== 'ok' && cached) adzunaJobs = cached.data.jobs.filter((j) => j.source === 'adzuna')
  const jobs = dedupe([...boardJobs, ...adzunaJobs])
  const stored = await writeCache<Stored>(dir, key, { jobs, total: jobs.length, fetchedAt: now.toISOString(), sources }, now)
  return { mode: 'live', query, ...stored.data, fromCache: false }
}
