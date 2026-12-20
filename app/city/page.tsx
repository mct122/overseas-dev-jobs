import type { Metadata } from 'next'
import { CityView } from '@/components/city/city-view'
import { MotionProvider } from '@/components/motion-provider'

export const metadata: Metadata = {
  title: '3D job city · Overseas Dev Jobs',
  description: 'The jobs of your last search as a 3D city: height and colour show how well each one matches your profile.',
}

export default function Page() {
  return (
    <MotionProvider>
      <CityView />
    </MotionProvider>
  )
}
