import { JobsView, type InitialList } from '@/components/jobs-view'
import { MotionProvider } from '@/components/motion-provider'
import { demoJobs, jobsMode } from '@/lib/jobs'
import { DEFAULT_LIST, toListItem } from '@/lib/list-state'
import { scoreJob } from '@/lib/match'
import { DEFAULT_PROFILE } from '@/lib/profile'

/**
 * Demo data is fixed, so the default list is rendered into the page at build
 * time: the card fields only, scored for the sample profile (what a first
 * visitor sees). Live data changes, so it is fetched in the browser.
 */
function initialList(): InitialList | null {
  if (jobsMode(process.env) !== 'demo') return null
  const { query, jobs } = demoJobs({ what: DEFAULT_LIST.q, where: DEFAULT_LIST.where, refresh: false })
  return { query, items: jobs.map((job) => toListItem({ job, match: scoreJob(job, DEFAULT_PROFILE) })) }
}

export default function Page() {
  return (
    <MotionProvider>
      <JobsView initialList={initialList()} />
    </MotionProvider>
  )
}
