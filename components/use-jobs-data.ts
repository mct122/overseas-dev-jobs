'use client'
import { startTransition, useCallback, useEffect, useRef, useState } from 'react'
import type { JobsQuery, JobsResponse } from '@/lib/jobs'

/**
 * The jobs behind the list. `data` is null until a search has answered; with a
 * server-rendered list the cards are on screen before that, so `loading`
 * starts false and the full postings of that same search are fetched once,
 * when `needFull` first turns true (a detail is shown, or the scores must
 * follow another profile). The cards stay on screen meanwhile (no skeletons).
 * `started` is false until the caller knows which search the visit starts with
 * (it calls `load` for any other than the server-rendered one), so the
 * full postings are never fetched for a list that is about to be replaced.
 */
export function useJobsData(serverQuery: JobsQuery | null, needFull: boolean, started: boolean) {
  const [data, setData] = useState<JobsResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(!serverQuery)
  const fullRequested = useRef(false)

  /**
   * Run a search and replace the list (skeletons while it loads). Its answer has
   * the full postings, so those of the server-rendered list are no longer fetched.
   */
  const load = useCallback(async (what: string, where: string, refresh = false) => {
    fullRequested.current = true
    setLoading(true)
    setFailed(false)
    try {
      const params = new URLSearchParams({ what, where })
      if (refresh) params.set('refresh', '1')
      const res = await fetch(`/api/jobs?${params}`)
      const json = (await res.json()) as JobsResponse
      // Rendering the list is a transition: split into short slices, never one long task.
      startTransition(() => {
        setData(json)
        setFailed(Boolean(json.error))
        setLoading(false)
      })
    } catch {
      setFailed(true)
      setLoading(false)
    }
  }, [])

  const what = serverQuery?.what
  const where = serverQuery?.where
  useEffect(() => {
    if (what === undefined || where === undefined || !started || !needFull || fullRequested.current) return
    fullRequested.current = true
    const params = new URLSearchParams({ what, where })
    fetch(`/api/jobs?${params}`)
      .then((res) => res.json() as Promise<JobsResponse>)
      .then((json) =>
        startTransition(() => {
          setData(json)
          setFailed(Boolean(json.error))
        }),
      )
      .catch(() => setFailed(true))
  }, [what, where, started, needFull])

  return { data, loading, failed, load }
}
