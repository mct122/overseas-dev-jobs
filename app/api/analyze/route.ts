import { AnalyzeError, analyzeJob } from '@/lib/analyze'
import { parseAnalyzeBody } from '@/lib/validate'

export async function POST(request: Request) {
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
