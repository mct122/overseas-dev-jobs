import { CheckView } from '@/components/check-view'
import { MotionProvider } from '@/components/motion-provider'

export default function Page() {
  return (
    <MotionProvider>
      <CheckView />
    </MotionProvider>
  )
}
