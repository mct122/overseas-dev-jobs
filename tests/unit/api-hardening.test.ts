import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEMO_JOBS } from '@/lib/sources/demo'
import { clientKey, createRateLimiter, rateLimitFromEnv } from '@/lib/rate-limit'
import { SECURITY_HEADERS } from '@/lib/security-headers'
import nextConfig from '../../next.config'

// The Anthropic SDK is faked: nothing leaves the machine and nothing is billed.
const parse = vi.fn()
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    beta = { messages: { parse } }
  },
}))
const { POST: analyze } = await import('@/app/api/analyze/route')

const call = (ip: string) =>
  analyze(
    new Request('http://x/api/analyze', {
      method: 'POST',
      headers: { 'x-forwarded-for': ip },
      body: JSON.stringify({ job: DEMO_JOBS[0], lang: 'en' }),
    }),
  )

afterEach(() => {
  vi.unstubAllEnvs()
  parse.mockReset()
})

describe('rate limiter', () => {
  it('allows `limit` requests per window, then asks the client to wait', () => {
    const rl = createRateLimiter(2, 60_000)
    expect(rl.take('a', 0)).toEqual({ ok: true })
    expect(rl.take('a', 1)).toEqual({ ok: true })
    expect(rl.take('a', 30_000)).toEqual({ ok: false, retryAfterSeconds: 30 })
    expect(rl.take('b', 30_000)).toEqual({ ok: true })
    expect(rl.take('a', 60_000)).toEqual({ ok: true })
  })

  it('keeps its key map bounded', () => {
    const rl = createRateLimiter(1, 60_000, 2)
    rl.take('a', 0)
    rl.take('b', 0)
    rl.take('c', 1)
    // 'a' was dropped to make room, so it starts a fresh window.
    expect(rl.take('a', 2)).toEqual({ ok: true })
  })

  it('reads the limit and the client key safely', () => {
    expect(rateLimitFromEnv({})).toBe(10)
    expect(rateLimitFromEnv({ AI_RATE_LIMIT_PER_MINUTE: '3' })).toBe(3)
    expect(rateLimitFromEnv({ AI_RATE_LIMIT_PER_MINUTE: '-1' })).toBe(10)
    expect(rateLimitFromEnv({ AI_RATE_LIMIT_PER_MINUTE: 'x' })).toBe(10)
    expect(clientKey(new Headers({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }))).toBe('1.2.3.4')
    expect(clientKey(new Headers({ 'x-real-ip': '5.6.7.8' }))).toBe('5.6.7.8')
    expect(clientKey(new Headers())).toBe('local')
  })
})

describe('POST /api/analyze rate limit', () => {
  it('limits live Claude calls per client with 429 + Retry-After', async () => {
    vi.stubEnv('DEMO_MODE', '')
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
    vi.stubEnv('AI_RATE_LIMIT_PER_MINUTE', '2')
    parse.mockResolvedValue({
      model: 'claude-opus-5-5',
      stop_reason: 'end_turn',
      parsed_output: { summary: 'S', mustHaves: [], niceToHaves: [], fit: [], gaps: [], questions: [] },
    })
    expect((await call('9.9.9.1')).status).toBe(200)
    expect((await call('9.9.9.1')).status).toBe(200)
    const limited = await call('9.9.9.1')
    expect(limited.status).toBe(429)
    expect(await limited.json()).toEqual({ error: 'rateLimited' })
    expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThan(0)
    expect(parse).toHaveBeenCalledTimes(2)
    // Another client still gets through.
    expect((await call('9.9.9.2')).status).toBe(200)
  })

  it('never limits demo mode', async () => {
    vi.stubEnv('DEMO_MODE', 'true')
    vi.stubEnv('AI_RATE_LIMIT_PER_MINUTE', '1')
    for (let i = 0; i < 4; i++) expect((await call('9.9.9.3')).status).toBe(200)
    expect(parse).not.toHaveBeenCalled()
  })
})

describe('security headers', () => {
  it('are sent on every path', async () => {
    const rules = await nextConfig.headers!()
    expect(rules).toEqual([{ source: '/:path*', headers: SECURITY_HEADERS }])
    const byKey = Object.fromEntries(SECURITY_HEADERS.map((h) => [h.key, h.value]))
    expect(byKey['X-Content-Type-Options']).toBe('nosniff')
    expect(byKey['X-Frame-Options']).toBe('DENY')
    expect(byKey['Content-Security-Policy']).toContain("frame-ancestors 'none'")
    expect(nextConfig.poweredByHeader).toBe(false)
  })
})
