import { connection } from 'next/server'
import { analysisMode } from '@/lib/analyze'
import { jobsMode } from '@/lib/jobs'

/** Which modes are active, so the UI can show the right banner. No secrets. */
export async function GET() {
  await connection()
  return Response.json({ jobs: jobsMode(process.env), analysis: analysisMode(process.env) })
}
