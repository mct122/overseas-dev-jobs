import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { adzunaLimit, cacheDir, cacheHours, isFresh, readCache, readUsage, recordCall, writeCache } from '@/lib/cache'

const dir = () => mkdtempSync(join(tmpdir(), 'odj-cache-'))

describe('cache', () => {
  it('stores and reads back data with its time', async () => {
    const d = dir()
    const now = new Date('2026-12-14T00:00:00Z')
    await writeCache(d, 'Jobs React/Vancouver', { a: 1 }, now)
    expect(await readCache(d, 'Jobs React/Vancouver')).toEqual({ savedAt: now.toISOString(), data: { a: 1 } })
    expect(await readCache(d, 'missing')).toBeNull()
  })

  it('treats broken files as empty', async () => {
    const d = dir()
    writeFileSync(join(d, 'bad.json'), '{not json')
    expect(await readCache(d, 'bad')).toBeNull()
  })

  it('does not throw when the folder cannot be written', async () => {
    const d = dir()
    const file = join(d, 'file')
    writeFileSync(file, 'x') // a file where a folder should be
    const origError = console.error
    console.error = () => {}
    await expect(writeCache(join(file, 'sub'), 'k', 1)).resolves.toMatchObject({ data: 1 })
    console.error = origError
  })

  it('knows when an entry is fresh', () => {
    const now = new Date('2026-12-14T12:00:00Z')
    expect(isFresh('2026-12-14T00:00:00Z', 24, now)).toBe(true)
    expect(isFresh('2026-12-13T11:59:00Z', 24, now)).toBe(false)
    expect(isFresh('2026-12-15T00:00:00Z', 24, now)).toBe(false) // from the future
    expect(isFresh('garbage', 24, now)).toBe(false)
  })

  it('reads settings with safe defaults', () => {
    expect(cacheHours({})).toBe(24)
    expect(cacheHours({ JOBS_CACHE_HOURS: '6' })).toBe(6)
    expect(cacheHours({ JOBS_CACHE_HOURS: '-1' })).toBe(24)
    expect(adzunaLimit({})).toBe(25)
    expect(adzunaLimit({ ADZUNA_MONTHLY_LIMIT: '0' })).toBe(0)
    expect(adzunaLimit({ ADZUNA_MONTHLY_LIMIT: 'lots' })).toBe(25)
    expect(cacheDir({ JOBS_CACHE_DIR: '/x' })).toBe('/x')
    expect(cacheDir({ VERCEL: '1' })).toContain('odj-cache')
    expect(cacheDir({})).toMatch(/\.cache$/)
  })

  it('counts Adzuna calls per month', async () => {
    const d = dir()
    const dec = new Date('2026-12-14T00:00:00Z')
    expect(await readUsage(d, dec)).toEqual({ month: '2026-12', calls: 0 })
    await recordCall(d, dec)
    expect(await recordCall(d, dec)).toEqual({ month: '2026-12', calls: 2 })
    expect(await readUsage(d, new Date('2027-01-01T00:00:00Z'))).toEqual({ month: '2027-01', calls: 0 })
  })
})
