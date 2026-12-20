import type { Metadata } from 'next'
import { WorldView } from '@/components/city/world-view'
import { MotionProvider } from '@/components/motion-provider'

export const metadata: Metadata = {
  title: 'World job city · Overseas Dev Jobs',
  description: 'Software developer pay in 13 tech hubs from official statistics, on a 3D world map, with sample jobs in each city.',
}

export default function Page() {
  return (
    <MotionProvider>
      <WorldView />
    </MotionProvider>
  )
}
