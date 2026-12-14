import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEMO_JOBS } from '@/lib/sources/demo'

// Integration: POST /api/analyze in live mode with the Anthropic SDK replaced
// by a fake, so no request leaves the machine and nothing is billed.
const parse = vi.fn()
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    beta = { messages: { parse } }
  },
}))
const { POST: analyze } = await import('@/app/api/analyze/route')

const call = () =>
  analyze(new Request('http://x/api/analyze', { method: 'POST', body: JSON.stringify({ job: DEMO_JOBS[0], lang: 'en' }) }))

afterEach(() => {
  vi.unstubAllEnvs()
  parse.mockReset()
})

describe('POST /api/analyze (live mode, SDK faked)', () => {
  it('returns the structured analysis from Claude', async () => {
    vi.stubEnv('DEMO_MODE', '')
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
    parse.mockResolvedValue({
      model: 'claude-opus-5-5',
      stop_reason: 'end_turn',
      parsed_output: { summary: 'S', mustHaves: ['A'], niceToHaves: [], fit: ['F'], gaps: [], questions: [] },
    })
    const res = await call()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({ mode: 'claude', model: 'claude-opus-5-5', analysis: { summary: 'S' } })
    const req = parse.mock.calls[0][0]
    expect(req.model).toBe('claude-opus-5-5')
    expect(req.messages[0].content).toContain('<job>')
  })

  it.each([
    ['API error', () => parse.mockRejectedValue(new Error('boom')), 502, 'apiError'],
    ['refusal', () => parse.mockResolvedValue({ stop_reason: 'refusal', parsed_output: null }), 422, 'refusal'],
    ['unparseable', () => parse.mockResolvedValue({ stop_reason: 'end_turn', parsed_output: null }), 502, 'unparseable'],
  ])('maps %s to an HTTP error', async (_name, setup, status, code) => {
    vi.stubEnv('DEMO_MODE', '')
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
    setup()
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await call()
    expect(res.status).toBe(status)
    expect(await res.json()).toEqual({ error: code })
    spy.mockRestore()
  })
})
