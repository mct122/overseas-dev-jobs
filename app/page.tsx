import { JobsView } from '@/components/jobs-view'
import { MotionProvider } from '@/components/motion-provider'

export default function Page() {
  return (
    <MotionProvider>
      <JobsView />
    </MotionProvider>
  )
}
