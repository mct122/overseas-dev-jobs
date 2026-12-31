import { describe, expect, it, vi } from 'vitest'
import {
  AnalyzeError,
  analysisMode,
  analyzeJob,
  buildUserMessage,
  demoAnalysis,
  extractiveSummary,
  sanitizeAnalysis,
  SYSTEM_PROMPT,
  type ParseClient,
} from '@/lib/analyze'
import { DEFAULT_PROFILE } from '@/lib/profile'
import { DEMO_JOBS } from '@/lib/sources/demo'

const fde = DEMO_JOBS.find((j) => j.id === 'demo-01')!
const parsed = {
  summary: 'An FDE role.',
  mustHaves: ['3+ years', '', 'React'],
  niceToHaves: [],
  fit: ['TypeScript'],
  gaps: ['RAG'],
  questions: ['Visa?', 'a', 'b', 'c', 'd'],
}

function fakeClient(response: object) {
  const parse = vi.fn(async () => response)
  return { client: { beta: { messages: { parse } } } as unknown as ParseClient, parse }
}

describe('analysisMode', () => {
  it('needs a key and no demo flag for Claude', () => {
    expect(analysisMode({})).toBe('demo')
    expect(analysisMode({ ANTHROPIC_API_KEY: 'k' })).toBe('claude')
    expect(analysisMode({ ANTHROPIC_API_KEY: 'k', DEMO_MODE: '1' })).toBe('demo')
  })
})

describe('demo analysis', () => {
  it('uses the pre-written summary in the chosen language', () => {
    expect(demoAnalysis(fde, DEFAULT_PROFILE, 'en').summary).toBe(fde.summary!.en)
    expect(demoAnalysis(fde, DEFAULT_PROFILE, 'ja').summary).toBe(fde.summary!.ja)
  })

  it('explains fit and gaps from the rule-based match', () => {
    const a = demoAnalysis(fde, DEFAULT_PROFILE, 'en')
    expect(a.fit[0]).toMatch(/^You list \d+ of the \d+ skills/)
    expect(a.gaps.join(' ')).toContain('RAG')
    expect(a.mustHaves[0]).toBe('Asks for 3+ years of experience')
    expect(a.questions.length).toBeGreaterThan(0)
  })

  it('falls back to the first sentences when no summary exists', () => {
    const { summary: _omit, ...noSummary } = fde
    void _omit
    expect(demoAnalysis(noSummary, DEFAULT_PROFILE, 'en').summary).toBe(extractiveSummary(fde.description))
  })

  it('analyzeJob never calls Claude in demo mode', async () => {
    const r = await analyzeJob(fde, DEFAULT_PROFILE, 'ja', { env: { DEMO_MODE: 'true', ANTHROPIC_API_KEY: 'k' } })
    expect(r.mode).toBe('demo')
    expect(r.model).toBeNull()
  })
})

describe('extractiveSummary', () => {
  it('cuts at sentence ends', () => {
    expect(extractiveSummary('One. Two. Three.', 10)).toBe('One. Two.')
    expect(extractiveSummary('no punctuation at all', 5)).toBe('no punctuation at all'.slice(0, 5))
  })

  it('keeps dotted words like Node.js inside their sentence', () => {
    const text = 'Help small retailers sell online. You will build a storefront with React and Next.js, then ship Node.js services. Remote in Canada.'
    expect(extractiveSummary(text)).toBe(text)
    expect(extractiveSummary(text, 60)).toBe('Help small retailers sell online.')
    expect(extractiveSummary('Uses Python 3.13 and FastAPI. Hybrid.', 40)).toBe('Uses Python 3.13 and FastAPI. Hybrid.')
  })

  it('never drops the start of a sentence', () => {
    // Before the fix, "Node." could not end a sentence, so matching restarted at "js".
    const text = 'Mission Robotics builds software for warehouse robots. You will ship Node.js services on AWS.'
    expect(extractiveSummary(text)).not.toContain('. js')
    expect(extractiveSummary(text)).toBe(text)
  })

  // Golden sentences: awkward cases a reader suggested keeping as a fixed set (DEV comment, 2026-12-30).
  // Each row is [text, its first sentence]. A summary cut at that length must end exactly there.
  const GOLDEN: [string, string][] = [
    ['Use e.g. Node.js daily. Next sentence.', 'Use e.g. Node.js daily.'],
    ['Tools (i.e. Git, Docker) are listed. Remote.', 'Tools (i.e. Git, Docker) are listed.'],
    ['React vs. Vue is your call. Hybrid.', 'React vs. Vue is your call.'],
    ['Work with the U.S. team. Remote.', 'Work with the U.S. team.'],
    ['Based in the U.S. We hire in Canada too.', 'Based in the U.S.'],
    ['Python 3.12 required. Go too.', 'Python 3.12 required.'],
    ['Pay is $120k/yr. Apply now!', 'Pay is $120k/yr.'],
    ['Ship v2.0. Then v3.', 'Ship v2.0.'],
    ['You will talk to partners. 2+ years required.', 'You will talk to partners.'],
  ]
  it.each(GOLDEN)('ends the first sentence of %j in the right place', (text, first) => {
    expect(extractiveSummary(text, first.length)).toBe(first)
    expect(extractiveSummary(text)).toBe(text)
  })

  it('splits Japanese sentences without spaces after 。', () => {
    expect(extractiveSummary('倉庫ロボットのソフトを作ります。Node.jsを使います。リモート可。', 30)).toBe('倉庫ロボットのソフトを作ります。Node.jsを使います。')
  })
})

describe('Claude analysis', () => {
  it('sends the job and profile as data and sanitises the reply', async () => {
    const { client, parse } = fakeClient({ stop_reason: 'end_turn', parsed_output: parsed, model: 'claude-opus-5-5' })
    const r = await analyzeJob(fde, DEFAULT_PROFILE, 'ja', { client, env: {} })
    expect(r.mode).toBe('claude')
    expect(r.analysis.mustHaves).toEqual(['3+ years', 'React'])
    expect(r.analysis.questions).toHaveLength(4)
    const req = (parse.mock.calls[0] as unknown[])[0] as Record<string, unknown>
    expect(req.model).toBe('claude-opus-5-5')
    expect(req.system).toBe(SYSTEM_PROMPT)
    expect(req.fallbacks).toBe('default')
    const content = (req.messages as { content: string }[])[0].content
    expect(content).toContain('<output_language>Japanese</output_language>')
    expect(content).toContain('<job>')
    expect(content).toContain('"skills":["Java"')
  })

  it('maps refusals, missing output and API errors', async () => {
    await expect(analyzeJob(fde, DEFAULT_PROFILE, 'en', { client: fakeClient({ stop_reason: 'refusal' }).client })).rejects.toMatchObject({ code: 'refusal', status: 422 })
    await expect(analyzeJob(fde, DEFAULT_PROFILE, 'en', { client: fakeClient({ stop_reason: 'end_turn', parsed_output: null }).client })).rejects.toMatchObject({ code: 'unparseable' })
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const failing = { beta: { messages: { parse: vi.fn(async () => { throw new Error('down') }) } } } as unknown as ParseClient
    await expect(analyzeJob(fde, DEFAULT_PROFILE, 'en', { client: failing })).rejects.toBeInstanceOf(AnalyzeError)
    spy.mockRestore()
  })

  it('clips long descriptions', () => {
    const msg = buildUserMessage({ ...fde, description: 'x'.repeat(20000) }, DEFAULT_PROFILE, 'en')
    expect(msg.length).toBeLessThan(13000)
  })

  it('sanitises odd model output', () => {
    const a = sanitizeAnalysis({ ...parsed, summary: '  hi  ', fit: Array(10).fill('x') })
    expect(a.summary).toBe('hi')
    expect(a.fit).toHaveLength(6)
  })
})
