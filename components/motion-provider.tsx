'use client'
import { LazyMotion, useReducedMotion } from 'motion/react'
import { createContext, useContext, type ReactNode } from 'react'

// The animation and layout features load in a separate chunk once the browser
// is idle, so they never compete with the first render. Components use `m.*`.
const loadFeatures = () =>
  new Promise<void>((resolve) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => resolve(), { timeout: 1500 }) : setTimeout(resolve, 200)))
    .then(() => import('./motion-features'))
    .then((mod) => mod.default)

export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      {children}
    </LazyMotion>
  )
}

/** Inside `<Still>` components render their final state with no transition. */
const StillContext = createContext(false)

export function Still({ when, children }: { when: boolean; children: ReactNode }) {
  return <StillContext.Provider value={when}>{children}</StillContext.Provider>
}

/** True when motion should be skipped: the user prefers reduced motion, or the view is still loading. */
export function useStill(): boolean {
  const reduced = useReducedMotion() ?? false
  const still = useContext(StillContext)
  return reduced || still
}
