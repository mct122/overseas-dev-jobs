import { afterEach, describe, expect, it, vi } from 'vitest'

// lib/modes keeps one request per page load, so each case loads a fresh copy.
async function freshModes() {
  vi.resetModules()
  return import('@/lib/modes')
}

afterEach(() => vi.unstubAllGlobals())

describe('fetchAnalysisMode', () => {
  it('reads the mode from /api/config once and reuses the answer', async () => {
    const fetchMock = vi.fn(async () => Response.json({ jobs: 'demo', analysis: 'demo' }))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchAnalysisMode } = await freshModes()
    expect(await fetchAnalysisMode()).toBe('demo')
    expect(await fetchAnalysisMode()).toBe('demo')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith('/api/config')
  })

  it('reports claude when the server says so', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ jobs: 'live', analysis: 'claude' }))
    const { fetchAnalysisMode } = await freshModes()
    expect(await fetchAnalysisMode()).toBe('claude')
  })

  it('treats an unreachable server as live, so nothing is sent without a click', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('offline')
    })
    const { fetchAnalysisMode } = await freshModes()
    expect(await fetchAnalysisMode()).toBe('claude')
  })
})
