import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// ============================================================
// Small file cache so the app stays free to run:
//  - search results are kept for JOBS_CACHE_HOURS (default 24), so opening
//    the page again does not call any API;
//  - Adzuna calls are counted per calendar month and stop at
//    ADZUNA_MONTHLY_LIMIT (default 25, the free trial allowance).
// Files live in .cache/ (git-ignored), or the temp folder on Vercel.
// ============================================================

type Env = Record<string, string | undefined>

export function cacheDir(env: Env = process.env): string {
  if (env.JOBS_CACHE_DIR) return env.JOBS_CACHE_DIR
  return env.VERCEL ? join(tmpdir(), 'odj-cache') : join(process.cwd(), '.cache')
}

const fileFor = (dir: string, key: string) => join(dir, `${key.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 80)}.json`)

export type Cached<T> = { savedAt: string; data: T }

export async function readCache<T>(dir: string, key: string): Promise<Cached<T> | null> {
  try {
    const parsed = JSON.parse(await readFile(fileFor(dir, key), 'utf8')) as Cached<T>
    return typeof parsed?.savedAt === 'string' && 'data' in parsed ? parsed : null
  } catch {
    return null
  }
}

export async function writeCache<T>(dir: string, key: string, data: T, now: Date = new Date()): Promise<Cached<T>> {
  const entry = { savedAt: now.toISOString(), data }
  try {
    await mkdir(dir, { recursive: true })
    await writeFile(fileFor(dir, key), JSON.stringify(entry))
  } catch (error) {
    // A read-only disk must not break the search; it only loses the cache.
    console.error('[cache] write failed', error)
  }
  return entry
}

export function isFresh(savedAt: string, hours: number, now: Date = new Date()): boolean {
  const age = now.getTime() - new Date(savedAt).getTime()
  return Number.isFinite(age) && age >= 0 && age < hours * 3_600_000
}

export function cacheHours(env: Env = process.env): number {
  const n = Number(env.JOBS_CACHE_HOURS)
  return Number.isFinite(n) && n > 0 ? n : 24
}

export function adzunaLimit(env: Env = process.env): number {
  const n = Number(env.ADZUNA_MONTHLY_LIMIT)
  return Number.isInteger(n) && n >= 0 ? n : 25
}

export type Usage = { month: string; calls: number }
const monthOf = (now: Date) => now.toISOString().slice(0, 7)

export async function readUsage(dir: string, now: Date = new Date()): Promise<Usage> {
  const cached = await readCache<Usage>(dir, 'adzuna-usage')
  const month = monthOf(now)
  return cached && cached.data.month === month ? cached.data : { month, calls: 0 }
}

export async function recordCall(dir: string, now: Date = new Date()): Promise<Usage> {
  const usage = await readUsage(dir, now)
  const next = { month: usage.month, calls: usage.calls + 1 }
  await writeCache(dir, 'adzuna-usage', next, now)
  return next
}
