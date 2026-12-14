import demoJobs from '@/data/demo-jobs.json'
import type { Job } from '../types'

/** Fictional postings bundled with the app for the public demo. */
export const DEMO_JOBS: Job[] = (demoJobs as Omit<Job, 'source'>[]).map((j) => ({ ...j, source: 'demo' }))

export function searchDemo(what: string): Job[] {
  const terms = what.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return DEMO_JOBS
  return DEMO_JOBS.filter((j) => {
    const text = `${j.title} ${j.company} ${j.description}`.toLowerCase()
    return terms.every((t) => text.includes(t))
  })
}
