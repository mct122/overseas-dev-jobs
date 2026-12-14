'use client'
import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_PROFILE, parseProfile, PROFILE_KEY } from './profile'
import { parsePrefs, PREFS_KEY, type Prefs } from './preferences'
import { parseTracker, TRACKER_KEY, type Tracker } from './tracker'
import type { Profile } from './types'

/** State mirrored to localStorage, loaded after hydration and synced across tabs. */
function useStored<T>(key: string, parse: (raw: string | null) => T, initial: T) {
  const [value, setValue] = useState<T>(initial)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read storage once after hydration
    setValue(parse(window.localStorage.getItem(key)))
    setLoaded(true)
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) setValue(parse(e.newValue))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [key, parse])

  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const v = typeof next === 'function' ? (next as (p: T) => T)(prev) : next
        window.localStorage.setItem(key, JSON.stringify(v))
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
