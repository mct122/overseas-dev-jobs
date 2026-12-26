'use client'
import Link from 'next/link'
import { startTransition, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ScoreRing } from '../score-ring'
import type { CityScene } from './city-scene'
import { useLang } from '@/lib/i18n'
import type { DictKey } from '@/lib/i18n-core'
import type { JobsResponse } from '@/lib/jobs'
import { layoutCity, TOUR_MS, tourAt, tourOrder, type CityJob, type DistrictKey } from '@/lib/city'
import { DEFAULT_LIST, LIST_KEY, resolveListState, visibleJobs, type ListState } from '@/lib/list-state'
import { scoreJob } from '@/lib/match'
import { useActiveProfile, useHidden } from '@/lib/store'
import type { Job } from '@/lib/types'

/** Remembered Motion switch of the 3D view ("off" = still). */
export const CITY_MOTION_KEY = 'odj.cityMotion'
const MOTION_EVENT = 'odj:city-motion'

function subscribeQuery(query: string) {
  return (cb: () => void) => {
    const mq = window.matchMedia(query)
    mq.addEventListener('change', cb)
    return () => mq.removeEventListener('change', cb)
  }
}
const REDUCED = '(prefers-reduced-motion: reduce)'
const SMALL = '(max-width: 640px)'
const subscribeReduced = subscribeQuery(REDUCED)
const subscribeSmall = subscribeQuery(SMALL)
const subscribeMotion = (cb: () => void) => {
  window.addEventListener('storage', cb)
  window.addEventListener(MOTION_EVENT, cb)
  return () => {
    window.removeEventListener('storage', cb)
    window.removeEventListener(MOTION_EVENT, cb)
  }
}
const readMotionOff = () => window.localStorage.getItem(CITY_MOTION_KEY) === 'off'

const DISTRICT_KEYS: Record<DistrictKey, DictKey> = {
  vancouver: 'city.area.vancouver',
  northVancouver: 'city.area.northVancouver',
  burnaby: 'city.area.burnaby',
  richmond: 'city.area.richmond',
  surrey: 'city.area.surrey',
  elsewhere: 'city.area.elsewhere',
  remote: 'city.area.remote',
}

/**
 * The 3D job city: the jobs of the last search, scored for the active
 * profile and filtered like the list (minimum match, remote only, hidden),
 * drawn as towers. The scene is decoration for sighted mouse and touch users;
 * the same jobs are in the list beside it, as buttons.
 */
export function CityView() {
  const { t, lang } = useLang()
  const { profile, loaded: profileLoaded } = useActiveProfile()
  const [hidden, , hiddenLoaded] = useHidden()
  const [list, setList] = useState<ListState | null>(null)
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [tourStep, setTourStep] = useState(0)
  const [sceneFailed, setSceneFailed] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<CityScene | null>(null)

  const osReduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED).matches, () => false)
  const small = useSyncExternalStore(subscribeSmall, () => window.matchMedia(SMALL).matches, () => false)
  const motionOff = useSyncExternalStore(subscribeMotion, readMotionOff, () => false)
  const still = osReduced || motionOff

  // The search and filters of the list (URL first, then the last visit), and its jobs.
  useEffect(() => {
    const state = resolveListState(window.location.search, window.localStorage.getItem(LIST_KEY))
    startTransition(() => setList(state))
    const params = new URLSearchParams({ what: state.q, where: state.where })
    let alive = true
    fetch(`/api/jobs?${params}`)
      .then((res) => res.json() as Promise<JobsResponse>)
      .then((json) => {
        if (!alive) return
        startTransition(() => {
          setJobs(json.jobs ?? [])
          setFailed(Boolean(json.error) && !(json.jobs ?? []).length)
        })
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [])

  const ready = jobs !== null && list !== null && profileLoaded && hiddenLoaded
  const ranked = useMemo(() => {
    if (!ready) return []
    const scored = jobs.map((job) => ({ job, match: scoreJob(job, profile) }))
    return visibleJobs(scored, { ...list, view: 'all', sort: 'match' }, new Set(), new Set(Object.keys(hidden)))
  }, [ready, jobs, list, profile, hidden])
  const cityJobs: CityJob[] = useMemo(
    () => ranked.map(({ job, match }) => ({ id: job.id, title: job.title, company: job.company, location: job.location, remote: job.remote, score: match.score })),
    [ranked],
  )
  const layout = useMemo(() => layoutCity(cityJobs), [cityJobs])
  const shown = useMemo(() => {
    const ids = new Set(layout.towers.map((tw) => tw.id))
    return ranked.filter(({ job }) => ids.has(job.id))
  }, [layout, ranked])
  const order = useMemo(() => tourOrder(layout.towers), [layout])
  const layoutKey = layout.towers.map((tw) => `${tw.id}:${tw.score}`).join('|')

  // Nothing picked: a tour visits the best matches in turn (the best one only, when still).
  useEffect(() => {
    if (still || picked || order.length < 2) return
    const timer = window.setInterval(() => setTourStep((s) => s + 1), TOUR_MS)
    return () => window.clearInterval(timer)
  }, [still, picked, order])
  const highlighted = picked ?? (still ? (order[0] ?? null) : tourAt(order, tourStep * TOUR_MS))
  const current = shown.find(({ job }) => job.id === highlighted) ?? null

  // Build the scene (again when the jobs, the stage size class or the language change).
  const stillRef = useRef(still)
  const highlightRef = useRef(highlighted)
  useEffect(() => {
    stillRef.current = still
    highlightRef.current = highlighted
  })
  useEffect(() => {
    const el = stage.current
    if (!el || !ready || !layoutKey) return
    let alive = true
    let scene: CityScene | null = null
    import('./city-scene')
      .then((mod) => {
        if (!alive) return
        if (!mod.webglAvailable()) {
          setSceneFailed(true)
          return
        }
        scene = new mod.CityScene(el, layout, {
          small,
          still: stillRef.current,
          districtLabel: (key) => t(DISTRICT_KEYS[key]),
          ringLabel: t('city.ringLabel'),
          // An empty tap keeps the current job; the list or "Back to the tour" clears it.
          onPick: (id) => id && setPicked(id),
        })
        scene.setSelected(highlightRef.current)
        sceneRef.current = scene
      })
      .catch(() => alive && setSceneFailed(true))
    return () => {
      alive = false
      scene?.dispose()
      sceneRef.current = null
    }
    // layout follows layoutKey; t follows lang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, layoutKey, small, lang])

  useEffect(() => sceneRef.current?.setSelected(highlighted), [highlighted])
  useEffect(() => sceneRef.current?.setStill(still), [still])

  function cameraAction(key: 'in' | 'out' | 'reset') {
    const scene = sceneRef.current
    if (key === 'reset') scene?.resetView()
    else scene?.zoomBy(key === 'in' ? 0.8 : 1.25)
  }

  function toggleMotion() {
    window.localStorage.setItem(CITY_MOTION_KEY, motionOff ? 'on' : 'off')
    window.dispatchEvent(new Event(MOTION_EVENT))
  }

  const empty = ready && !failed && layout.towers.length === 0
  const link = 'font-semibold text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent'
  const search = list ?? DEFAULT_LIST

  return (
    <div className="px-6 pb-24 pt-6 md:px-10" data-testid="city">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-3xl font-extrabold md:text-4xl">{t('city.title')}</h1>
        <span className="flex flex-wrap gap-x-4">
          <Link href="/city/world" className={link} data-testid="city-to-world">
            {t('city.toWorld')}
          </Link>
          <Link href="/" className={link} data-testid="city-to-list">
            {t('city.toList')}
          </Link>
        </span>
      </div>
      <p className="mt-2 max-w-3xl text-sm text-soft">{t('city.lead', { what: search.q, where: search.where })}</p>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <div
            ref={stage}
            className="relative h-[52vh] min-h-[320px] overflow-hidden rounded-card bg-[#070d1a] shadow-card md:h-[560px]"
            data-testid="city-stage"
            data-still={still ? 'true' : 'false'}
            data-towers={layout.towers.length}
          >
            {ready && !failed && !empty && !sceneFailed ? (
              <>
                <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5" data-testid="city-controls">
                  {[
                    { key: 'in' as const, label: t('city.zoomIn'), icon: '+' },
                    { key: 'out' as const, label: t('city.zoomOut'), icon: '−' },
                    { key: 'reset' as const, label: t('city.resetView'), icon: '⟲' },
                  ].map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => cameraAction(b.key)}
                      aria-label={b.label}
                      title={b.label}
                      className="grid h-9 w-9 place-items-center rounded-full bg-[rgba(7,13,26,.78)] text-lg font-bold leading-none text-[#dbe5ff] shadow-card ring-1 ring-white/15 hover:bg-[rgba(30,50,90,.9)]"
                      data-testid={`city-${b.key === 'reset' ? 'reset-view' : `zoom-${b.key}`}`}
                    >
                      <span aria-hidden="true">{b.icon}</span>
                    </button>
                  ))}
                </div>
                <p className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-[rgba(7,13,26,.72)] px-2.5 py-1 text-[11.5px] text-[#c9d6f5]" data-testid="city-hint">
                  <span className="pointer-coarse:hidden">{t('city.controlsHint')}</span>
                  <span className="hidden pointer-coarse:inline">{t('city.controlsHintTouch')}</span>
                </p>
                <p className="absolute bottom-2 right-3 z-10 text-[10.5px] text-[#9fb0d6]" data-testid="city-credit">
                  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">
                    {t('city.mapCredit')}
                  </a>
                </p>
              </>
            ) : null}
            {!ready && !failed ? <p className="absolute inset-0 grid place-items-center text-sm text-[#c9d6f5]">{t('city.loading')}</p> : null}
            {failed ? (
              <p role="alert" className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-[#c9d6f5]" data-testid="city-error">
                {t('city.failed')}
              </p>
            ) : null}
            {empty ? (
              <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-[#c9d6f5]" data-testid="city-empty">
                {t('city.empty')}
              </p>
            ) : null}
            {sceneFailed ? (
              <div className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-[#c9d6f5]" data-testid="city-fallback">
                <p>
                  {t('city.noWebgl')}{' '}
                  <Link href="/" className="font-bold text-white underline">
                    {t('city.toList')}
                  </Link>
                </p>
              </div>
            ) : null}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-fg">
            <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5" data-testid="city-legend" aria-label={t('city.legendTitle')}>
              <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="whitespace-nowrap">{t('city.legend')}</span>
                <span className="flex items-center gap-2">
                  <span aria-hidden="true" className="h-2.5 w-28 rounded-full bg-[linear-gradient(90deg,#1d3a8a,#2f6fed,#22d3ee,#a3e635)]" />
                  <span className="whitespace-nowrap text-soft">{t('city.legendRange')}</span>
                </span>
              </li>
              <li className="flex items-center gap-2" data-testid="city-legend-top">
                <span aria-hidden="true" className="rounded-full bg-[#a3e635] px-1.5 text-xs font-extrabold text-[#0b1426]">#1</span>
                <span>{t('city.legendTop')}</span>
              </li>
              <li className="flex items-center gap-2" data-testid="city-legend-ring">
                <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full border-2 border-[#2f6fed]" />
                <span>{t('city.legendRing')}</span>
              </li>
            </ul>
            <button
              type="button"
              role="switch"
              aria-checked={!still}
              disabled={osReduced}
              onClick={toggleMotion}
              className="inline-flex items-center gap-2 rounded-full bg-panel px-3 py-1.5 font-semibold text-fg shadow-card disabled:opacity-60"
              data-testid="city-motion"
            >
              <span aria-hidden="true" className={`h-4 w-7 rounded-full p-0.5 transition-colors ${still ? 'bg-line-strong/50' : 'bg-accent'}`}>
                <span className={`block h-3 w-3 rounded-full bg-white transition-transform ${still ? '' : 'translate-x-3'}`} />
              </span>
              {t('city.motion')}
            </button>
          </div>
          {osReduced ? <p className="mt-1 text-[12.5px] text-dim">{t('city.motionOs')}</p> : null}
        </div>

        <aside className="min-w-0 space-y-4" aria-label={t('city.panel')}>
          {/* Announced only when the user picks a job; the tour changes every few seconds and stays silent. */}
          <section className="rounded-card bg-panel p-5 shadow-card" aria-live={picked ? 'polite' : 'off'} data-testid="city-picked">
            {!picked && !still && current && order.length > 1 ? (
              <p className="mb-3 text-[12.5px] font-semibold text-accent" data-testid="city-touring">
                {t('city.touring', { n: order.indexOf(current.job.id) + 1, total: order.length })}
              </p>
            ) : null}
            {current ? (
              <div className="flex items-start gap-4">
                <ScoreRing score={current.match.score} label={t('city.scoreLabel', { n: current.match.score })} />
                <div className="min-w-0">
                  <p className="text-[13px] text-soft">
                    {current.job.company} · {current.job.location}
                  </p>
                  <h2 className="mt-0.5 text-base font-extrabold leading-snug" data-testid="city-picked-title">
                    {current.job.title}
                  </h2>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <Link href={`/#${encodeURIComponent(current.job.id)}`} className={link} data-testid="city-open">
                      {t('city.open')}
                    </Link>
                    {picked && !still && order.length > 1 ? (
                      <button type="button" onClick={() => setPicked(null)} className={link} data-testid="city-resume-tour">
                        {t('city.resumeTour')}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-soft">{t('city.pickHint')}</p>
            )}
          </section>
          {shown.length ? (
            <section className="rounded-card bg-panel p-3 shadow-card">
              <h2 className="px-2 pb-2 pt-1 text-sm font-extrabold">{t('city.listHeading', { n: shown.length })}</h2>
              <ol className="max-h-[360px] space-y-1 overflow-y-auto" data-testid="city-list">
                {shown.map(({ job, match }) => (
                  <li key={job.id}>
                    <button
                      type="button"
                      aria-pressed={picked === job.id}
                      onClick={() => setPicked((p) => (p === job.id ? null : job.id))}
                      className={`flex w-full items-center gap-3 rounded-[14px] px-2 py-1.5 text-left text-[13px] transition-colors ${
                        highlighted === job.id ? 'bg-raised' : 'hover:bg-raised'
                      }`}
                      data-city-job={job.id}
                    >
                      <span className="w-8 shrink-0 text-right font-extrabold tabular-nums text-accent">{match.score}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-bold text-fg">{job.title}</span>
                        <span className="block truncate text-soft">
                          {job.company} · {job.remote ? t('city.area.remote') : job.location}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              {layout.dropped ? <p className="px-2 pt-2 text-[12.5px] text-dim">{t('city.dropped', { n: layout.dropped })}</p> : null}
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  )
}
