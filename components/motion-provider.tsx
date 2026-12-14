'use client'
import { LazyMotion } from 'motion/react'
import type { ReactNode } from 'react'

// The animation and layout features load in a separate chunk after the page,
// so the first paint does not wait for them. Components use `m.*`.
const loadFeatures = () => import('./motion-features').then((mod) => mod.default)

export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      {children}
    </LazyMotion>
  )
}
