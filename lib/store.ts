'use client'
import { startTransition, useCallback, useEffect, useState } from 'react'
import { HIDDEN_KEY, parseHidden, type Hidden } from './marks'
import { ONBOARDING_KEY, parseOnboarding, type Onboarding } from './onboarding'
import { DEFAULT_PROFILE, parseProfile, PROFILE_KEY } from './profile'
import { parsePrefs, PREFS_KEY, type Prefs } from './preferences'
import { parseTracker, TRACKER_KEY, type Tracker } from './tracker'
import type { Profile } from './types'

const LOCAL_EVENT = 'odj:store'

/** State mirrored to localStorage, loaded after hydration and synced across tabs. */
function useStored<T>(key: string, parse: (raw: string | null) => T, initial: T) {
  const [value, setValue] = useState<T>(initial)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    // Read storage once after hydration. A transition: the re-render it causes
    // is split into short slices, so it never blocks input for long.
    startTransition(() => {
      setValue(parse(window.localStorage.getItem(key)))
      setLoaded(true)
    })
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) setValue(parse(e.newValue))
    }
    // Same tab: other components using the same key follow along.
    const onLocal = (e: Event) => {
      if ((e as CustomEvent<string>).detail === key) setValue(parse(window.localStorage.getItem(key)))
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener(LOCAL_EVENT, onLocal)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(LOCAL_EVENT, onLocal)
    }
  }, [key, parse])

  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const v = typeof next === 'function' ? (next as (p: T) => T)(prev) : next
        const raw = JSON.stringify(v)
        if (window.localStorage.getItem(key) !== raw) {
          window.localStorage.setItem(key, raw)
          queueMicrotask(() => window.dispatchEvent(new CustomEvent(LOCAL_EVENT, { detail: key })))
        }
        return v
      })
    },
    [key],
  )
  return [value, update, loaded] as const
}

export function useProfile() {
  return useStored<Profile>(PROFILE_KEY, parseProfile, DEFAULT_PROFILE)
}

export function useTracker() {
  return useStored<Tracker>(TRACKER_KEY, parseTracker, {})
}

export function usePrefs() {
  return useStored<Prefs>(PREFS_KEY, parsePrefs, {})
}

export function useHidden() {
  return useStored<Hidden>(HIDDEN_KEY, parseHidden, {})
}

export function useOnboarding() {
  return useStored<Onboarding>(ONBOARDING_KEY, parseOnboarding, { done: true })
}
