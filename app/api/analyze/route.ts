import { AnalyzeError, analysisMode, analyzeJob } from '@/lib/analyze'
import { clientKey, createRateLimiter, rateLimitFromEnv, type RateLimiter } from '@/lib/rate-limit'
import { parseAnalyzeBody } from '@/lib/validate'

// Only live Claude calls are limited; demo mode costs nothing. The limiter is
// rebuilt if AI_RATE_LIMIT_PER_MINUTE changes, so the runtime value is used.
let limiter: { limit: number; rl: RateLimiter } | undefined

export async function POST(request: Request) {
  if (analysisMode(process.env) === 'claude') {
    const limit = rateLimitFromEnv(process.env)
    if (limiter?.limit !== limit) limiter = { limit, rl: createRateLimiter(limit) }
    const allowed = limiter.rl.take(clientKey(request.headers))
    if (!allowed.ok) {
      return Response.json(
        { error: 'rateLimited' },
        { status: 429, headers: { 'Retry-After': String(allowed.retryAfterSeconds) } },
      )
    }
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'badBody' }, { status: 400 })
  }
  const input = parseAnalyzeBody(body)
  if (!input) return Response.json({ error: 'badBody' }, { status: 400 })
  try {
    return Response.json(await analyzeJob(input.job, input.profile, input.lang))
  } catch (error) {
    if (error instanceof AnalyzeError) return Response.json({ error: error.code }, { status: error.status })
    throw error
  }
}
