'use client'
import { startTransition, useCallback, useEffect, useState } from 'react'
import { HIDDEN_KEY, parseHidden, type Hidden } from './marks'
import { activeProfile, isSampleProfile, ONBOARDING_KEY, parseOnboarding, parseScoreFor, SCORE_FOR_KEY, type Onboarding, type ScoreFor } from './onboarding'
import { DEFAULT_PROFILE, parseProfile, PROFILE_KEY } from './profile'
import { BLIND_KEY, parseBlindLabels, type BlindLabels } from './blind-label'
import { parsePrefs, PREFS_KEY, type Prefs } from './preferences'
import { parseTracker, TRACKER_KEY, type Tracker } from './tracker'
import { LIST_KEY } from './list-state'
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

export function useBlindLabels() {
  return useStored<BlindLabels>(BLIND_KEY, parseBlindLabels, {})
}

export function useHidden() {
  return useStored<Hidden>(HIDDEN_KEY, parseHidden, {})
}

export function useOnboarding() {
  return useStored<Onboarding>(ONBOARDING_KEY, parseOnboarding, { done: true })
}

export function useScoreFor() {
  return useStored<ScoreFor>(SCORE_FOR_KEY, parseScoreFor, 'me')
}

/**
 * The profile that scores jobs (see activeProfile), with the visitor's own
 * profile for edits. `hasOwn`: the visitor has set something of their own.
 */
export function useActiveProfile() {
  const [own, setOwn, ownLoaded] = useProfile()
  const [scoreFor, setScoreFor, forLoaded] = useScoreFor()
  const hasOwn = !isSampleProfile(own)
  return {
    profile: activeProfile(own, scoreFor),
    own,
    setOwn,
    hasOwn,
    scoreFor: hasOwn ? scoreFor : ('sample' as const),
    setScoreFor,
    loaded: ownLoaded && forLoaded,
  }
}

/** Everything personal this app keeps in the browser (language and the guide flag stay). */
export const PERSONAL_KEYS = [PROFILE_KEY, SCORE_FOR_KEY, TRACKER_KEY, HIDDEN_KEY, PREFS_KEY, LIST_KEY, BLIND_KEY]

/** Removes the personal data and tells every open view to reload it. */
export function clearPersonalData() {
  for (const key of PERSONAL_KEYS) {
    window.localStorage.removeItem(key)
    window.dispatchEvent(new CustomEvent(LOCAL_EVENT, { detail: key }))
  }
}
