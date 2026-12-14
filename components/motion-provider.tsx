'use client'
import { LazyMotion, useReducedMotion } from 'motion/react'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

// The animation and layout features are a separate chunk, loaded on the first
// pointer, touch or key input (or after the page has been idle a few seconds),
// so they never compete with the first render. Until they are in, every
// component renders its final state with no transition. Components use `m.*`.
let features: Promise<typeof import('./motion-features').default> | null = null
const loadFeatures = () => (features ??= import('./motion-features').then((mod) => mod.default))

const ReadyContext = createContext(false)

export function MotionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let done = false
    const start = () => {
      if (done) return
      done = true
      cleanup()
      void loadFeatures().then(() => {
        document.documentElement.dataset.motion = 'ready'
        setReady(true)
      })
    }
    const events = ['pointerdown', 'touchstart', 'keydown'] as const
    for (const e of events) window.addEventListener(e, start, { passive: true, capture: true })
    const timer = setTimeout(() => (typeof requestIdleCallback === 'function' ? requestIdleCallback(start) : start()), 4000)
    function cleanup() {
      for (const e of events) window.removeEventListener(e, start, { capture: true })
      clearTimeout(timer)
    }
    return cleanup
  }, [])
  return (
    <ReadyContext.Provider value={ready}>
      <LazyMotion features={loadFeatures} strict>
        {children}
      </LazyMotion>
    </ReadyContext.Provider>
  )
}

/** True once the motion features have loaded. */
export function useMotionReady(): boolean {
  return useContext(ReadyContext)
}

/** True when motion should be skipped: the user prefers reduced motion, or the features are not loaded yet. */
export function useStill(): boolean {
  const reduced = useReducedMotion() ?? false
  const ready = useContext(ReadyContext)
  return reduced || !ready
}
