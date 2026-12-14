import { getJobs, parseJobsQuery } from '@/lib/jobs'

export async function GET(request: Request) {
  const query = parseJobsQuery(new URL(request.url).searchParams)
  const result = await getJobs(query)
  return Response.json(result, { status: result.error ? 502 : 200 })
}
