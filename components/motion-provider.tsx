'use client'
import { LazyMotion, useReducedMotion } from 'motion/react'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

// Used only by the pages that animate (Jobs, Check a posting), not by the root
// layout, so Tracker and Profile never load the motion code.
//
// The animation and layout features are a separate chunk, requested on the
// first pointer, touch or key input, so they never compete with the first
// render or with hydration. Until they are in, every component renders its
// final state with no transition. Components use `m.*`.
let features: Promise<typeof import('./motion-features').default> | null = null
let markIntent: () => void = () => {}
const intent = new Promise<void>((resolve) => {
  markIntent = resolve
})

// LazyMotion calls this on mount; the chunk itself is only requested after the first input.
const loadFeatures = () => (features ??= intent.then(() => import('./motion-features').then((mod) => mod.default)))

const ReadyContext = createContext(false)

export function MotionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    const events = ['pointerdown', 'touchstart', 'keydown'] as const
    const start = () => {
      cleanup()
      markIntent()
    }
    function cleanup() {
      for (const e of events) window.removeEventListener(e, start, { capture: true })
    }
    for (const e of events) window.addEventListener(e, start, { passive: true, capture: true })
    void loadFeatures().then(() => {
      if (!alive) return
      document.documentElement.dataset.motion = 'ready'
      setReady(true)
    })
    return () => {
      alive = false
      cleanup()
    }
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
