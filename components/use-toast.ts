'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

export type Toast = { id: number; text: string; undo?: () => void }

/** How long a toast stays before it closes by itself. */
const TOAST_MS = 7000

/**
 * One toast at a time: a new one replaces the current one and restarts the
 * timer. The id lets the timer close only the toast it was started for.
 */
export function useToast() {
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seq = useRef(0)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const showToast = useCallback((text: string, undo?: () => void) => {
    if (timer.current) clearTimeout(timer.current)
    const id = (seq.current += 1)
    setToast({ id, text, undo })
    timer.current = setTimeout(() => setToast((cur) => (cur?.id === id ? null : cur)), TOAST_MS)
  }, [])

  const dismissToast = useCallback(() => setToast(null), [])

  return { toast, showToast, dismissToast }
}
