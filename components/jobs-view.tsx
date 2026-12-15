'use client'
import { AnimatePresence, m } from 'motion/react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { startTransition, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { useMotionReady, useStill } from './motion-provider'
import { Onboarding } from './onboarding'
import { ScoreRing } from './score-ring'
import { verdict } from '@/lib/explain'
import { useLang } from '@/lib/i18n'
import { formatCad, type DictKey } from '@/lib/i18n-core'
import type { JobsQuery, JobsResponse } from '@/lib/jobs'
import {
  changedFilters,
  DEFAULT_LIST,
  hasFilters,
  LIST_KEY,
  MIN_SCORES,
  resolveListState,
  SORTS,
  toQuery,
  VIEWS,
  hasScoreTies,
  visibleJobs,
  withReasons,
  type ListItem,
  type ListJob,
  type ListState,
  type CardReason,
} from '@/lib/list-state'
import { hideJob, isSaved, toggleSaved, unhideJob } from '@/lib/marks'
import { scoreJob } from '@/lib/match'
import { MOTION, tween } from '@/lib/motion'
import { isSampleProfile } from '@/lib/onboarding'
import { minSalaryFromInput } from '@/lib/profile'
import { fetchAnalysisMode } from '@/lib/modes'
import { useActiveProfile, useHidden, useOnboarding, useTracker } from '@/lib/store'

/** Placeholder with the shape of the job detail, while jobs or the detail code load. */
function DetailSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6" data-testid="detail-skeleton">
      <div className="flex items-start gap-5">
        <span className="h-[76px] w-[76px] shrink-0 rounded-full border-[5px] border-line" />
        <span className="mt-2 block h-7 w-2/3 rounded-full bg-line" />
      </div>
      <div className="h-24 rounded-card bg-panel shadow-card" />
      <div className="h-32 rounded-card bg-panel shadow-card" />
    </div>
  )
}

// The detail is its own chunk: on a phone it is needed only once a job is
// opened, so it stays out of the startup JavaScript. Touching a card starts the
// download a moment before the tap ends.
const loadDetail = () => import('./job-detail')
const JobDetail = dynamic(() => loadDetail().then((mod) => mod.JobDetail), { loading: DetailSkeleton })

// Two columns (list and detail side by side) from Tailwind's `lg` breakpoint.
const WIDE = '(min-width: 1024px)'
const subscribeWide = (cb: () => void) => {
  const mq = window.matchMedia(WIDE)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
const isWide = () => window.matchMedia(WIDE).matches

type Toast = { id: number; text: string; undo?: () => void }

// Room under the card text for the labelled Save and Hide buttons (they sit on
// top of the card button, so they cannot be inside it).
const ACTION_ROW = 'mt-2 h-8'

const ACTION = 'inline-flex h-8 items-center gap-1.5 rounded-full border bg-panel px-3 text-xs font-bold transition-colors'

// One line, always present (empty when there is nothing to say), so cards keep one height.
const REASON_ROW = 'mt-1 flex h-4'

/** The top one or two reasons next to the score, e.g. "React, Next.js match · Remote OK" or a blocker. */
function CardReasons({ reasons }: { reasons: CardReason[] }) {
  const { t, lang } = useLang()
  const text = (r: CardReason) =>
    r.kind === 'skills'
      ? t('card.why.skills', { skills: r.skills.join(lang === 'ja' ? '・' : ', ') })
      : t(`card.why.${r.kind === 'blocker' ? r.blocker : r.kind}` as DictKey)
  return (
    <span className={`${REASON_ROW} min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs font-semibold leading-4`} data-testid="card-reasons">
      {reasons.map((r, i) => (
        <span key={i} className={`flex min-w-0 items-center gap-1.5 ${i === reasons.length - 1 ? 'truncate' : 'shrink-0'}`} data-reason={r.kind === 'blocker' ? r.blocker : r.kind}>
          {i > 0 && <span aria-hidden="true" className="text-dim">·</span>}
          <span className={`truncate ${r.kind === 'blocker' ? 'text-warn' : 'text-accent'}`}>{text(r)}</span>
        </span>
      ))}
    </span>
  )
}

const VERDICT_TONE = { apply: 'bg-accent/10 text-accent', stretch: 'bg-raised text-soft', skip: 'bg-raised text-dim' } as const

function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  )
}

function HideIcon({ undo }: { undo: boolean }) {
  return undo ? (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h11a5 5 0 0 1 0 10h-3" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

/** Grey placeholder with the same size as a job card, shown while jobs load (no layout shift when they arrive). */
function SkeletonCard() {
  return (
    <li aria-hidden="true" className="flex items-center gap-4 rounded-card bg-panel/70 p-4 shadow-card" data-testid="skeleton">
      <span className="h-14 w-14 shrink-0 rounded-full border-[5px] border-line" />
      <span className="min-w-0 flex-1">
        <span className="flex h-6 items-center">
          <span className="h-3.5 w-3/4 rounded-full bg-line" />
        </span>
        <span className="flex h-5 items-center">
          <span className="h-3 w-1/2 rounded-full bg-line/70" />
        </span>
        <span className={`${REASON_ROW} items-center`}>
          <span className="h-2.5 w-2/5 rounded-full bg-line/60" />
        </span>
        <span className="mt-1.5 flex h-5 items-center">
          <span className="h-2.5 w-1/3 rounded-full bg-line/70" />
        </span>
        <span className={`${ACTION_ROW} flex items-center`}>
          <span className="h-4 w-28 rounded-full bg-line/70" />
        </span>
      </span>
    </li>
  )
}

/** The default search as rendered on the server: the card fields and the scores for the sample profile. */
export type InitialList = { query: JobsQuery; items: ListItem[] }

/**
 * `initialList` (demo mode): the default search rendered on the server, so the
 * list is in the HTML, ranked for the sample profile as a first visitor sees
 * it, and the page carries only what the cards show. The full postings (for
 * the detail and for re-scoring) are fetched when first needed: a job is
 * shown in detail, or the profile is not the sample one. Without it (live
 * data) the list is fetched after hydration, behind card-sized skeletons.
 */
export function JobsView({ initialList = null }: { initialList?: InitialList | null }) {
  const { t, lang } = useLang()
  // Scores follow the visitor's own profile, or the sample when they switch to it.
  const { profile, setOwn, hasOwn, scoreFor, setScoreFor, loaded: profileLoaded } = useActiveProfile()
  const [tracker, setTracker] = useTracker()
  const [hidden, setHidden, hiddenLoaded] = useHidden()
  const [onboarding, setOnboarding, onboardingLoaded] = useOnboarding()
  const [state, setState] = useState<ListState>(DEFAULT_LIST)
  const [ready, setReady] = useState(false)
  const [what, setWhat] = useState(DEFAULT_LIST.q)
  const [where, setWhere] = useState(DEFAULT_LIST.where)
  const [data, setData] = useState<JobsResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(!initialList)
  const fullRequested = useRef(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mobileDetail, setMobileDetail] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  // Phone only: the filters and sort fold behind one button (closed at first), so the first cards are on screen.
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const [analysisMode, setAnalysisMode] = useState<'claude' | 'demo' | null>(null)
  // The detail column is only rendered where it is visible: always on a wide
  // screen, on a phone once a job is opened (no hidden detail work at startup).
  const wide = useSyncExternalStore(subscribeWide, isWide, () => false)
  const showDetail = wide || mobileDetail
  const focusDetail = useRef(false)
  const reduced = useStill()
  const motionReady = useMotionReady()
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const toastSeq = useRef(0)
  const backFocus = useRef<string | null>(null)

  const load = useCallback(async (w: string, l: string, refresh = false) => {
    setLoading(true)
    setFailed(false)
    try {
      const params = new URLSearchParams({ what: w, where: l })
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

  // Restore search, filters, sort and view from the URL (shared links) or from the last visit.
  useEffect(() => {
    const initial = resolveListState(window.location.search, window.localStorage.getItem(LIST_KEY))
    const fromHash = window.location.hash.slice(1)
    startTransition(() => {
      setState(initial)
      setWhat(initial.q)
      setWhere(initial.where)
      setReady(true)
      if (fromHash) {
        setSelectedId(decodeURIComponent(fromHash))
        if (!isWide()) setMobileDetail(true)
      }
    })
    // The list in the HTML is the default search; fetch only when another one was asked for (or with live data).
    const sameSearch = initialList && initial.q === initialList.query.what && initial.where === initialList.query.where
    if (!sameSearch) {
      fullRequested.current = true
      // eslint-disable-next-line react-hooks/set-state-in-effect -- start the request once after hydration
      void load(initial.q, initial.where)
    }
  }, [load, initialList])

  // The full postings behind the server-rendered cards: fetched once, when a
  // detail is shown or the scores must follow a profile other than the sample.
  // The cards stay on screen meanwhile (no skeletons).
  const needFull = showDetail || (profileLoaded && !isSampleProfile(profile))
  useEffect(() => {
    if (!initialList || !needFull || fullRequested.current) return
    fullRequested.current = true
    const params = new URLSearchParams({ what: initialList.query.what, where: initialList.query.where })
    fetch(`/api/jobs?${params}`)
      .then((res) => res.json() as Promise<JobsResponse>)
      .then((json) =>
        startTransition(() => {
          setData(json)
          setFailed(Boolean(json.error))
        }),
      )
      .catch(() => setFailed(true))
  }, [initialList, needFull])

  // A returning visitor with their own profile, filters or hidden jobs: the head
  // script hid the server-rendered list (see app/layout.tsx); show it once it is
  // ranked their way, so it never visibly reorders.
  useEffect(() => {
    const theirWay = data !== null || failed || isSampleProfile(profile)
    if (ready && profileLoaded && hiddenLoaded && theirWay) delete document.documentElement.dataset.listWait
  }, [ready, profileLoaded, hiddenLoaded, data, failed, profile])

  // The analysis mode is only needed by the detail, so it is asked for when the detail is first shown.
  useEffect(() => {
    if (!showDetail || analysisMode) return
    let alive = true
    void fetchAnalysisMode().then((mode) => {
      if (alive) setAnalysisMode(mode)
    })
    return () => {
      alive = false
    }
  }, [showDetail, analysisMode])

  // On a phone, once the opened job's detail is on screen: start at the top, focus its title.
  const onDetailShown = useCallback(() => {
    if (!focusDetail.current) return
    focusDetail.current = false
    window.scrollTo({ top: 0 })
    document.getElementById('detail-title')?.focus()
  }, [])

  // Keep the URL and storage in step with the list state.
  useEffect(() => {
    if (!ready) return
    window.localStorage.setItem(LIST_KEY, JSON.stringify(state))
    const url = `${window.location.pathname}${toQuery(state)}${window.location.hash}`
    if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`) history.replaceState(history.state, '', url)
  }, [state, ready])

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    },
    [],
  )

  const scored = useMemo(() => (data?.jobs ?? []).map((job) => withReasons({ job, match: scoreJob(job, profile) })), [data, profile])
  // The cards: the full postings once fetched, else the server-rendered list.
  const items: ListItem[] = useMemo(() => (data ? scored : (initialList?.items ?? [])), [data, scored, initialList])
  const listed = data !== null || initialList !== null
  const savedIds = useMemo(() => new Set(items.filter(({ job }) => isSaved(tracker, job.id)).map(({ job }) => job.id)), [items, tracker])
  const hiddenIds = useMemo(() => new Set(Object.keys(hidden)), [hidden])
  const ranked = useMemo(() => visibleJobs(items, state, savedIds, hiddenIds), [items, state, savedIds, hiddenIds])
  const counts = useMemo(
    () => ({
      all: visibleJobs(items, { ...state, view: 'all' }, savedIds, hiddenIds).length,
      saved: items.filter(({ job }) => savedIds.has(job.id)).length,
      hidden: items.filter(({ job }) => hiddenIds.has(job.id)).length,
    }),
    [items, state, savedIds, hiddenIds],
  )
  const unfilteredAll = items.filter(({ job }) => !hiddenIds.has(job.id)).length

  const selected = ranked.find((r) => r.job.id === selectedId) ?? ranked[0]
  const selectedFull = selected && scored.find((r) => r.job.id === selected.job.id)
  const update = (patch: Partial<ListState>) => setState((s) => ({ ...s, ...patch }))

  function showToast(text: string, undo?: () => void) {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    const id = (toastSeq.current += 1)
    setToast({ id, text, undo })
    toastTimer.current = setTimeout(() => setToast((cur) => (cur?.id === id ? null : cur)), 7000)
  }

  function focusCard(id: string | undefined) {
    requestAnimationFrame(() => {
      const el = id ? document.querySelector<HTMLElement>(`[data-job-id="${CSS.escape(id)}"]`) : null
      ;(el ?? document.getElementById('job-list-heading'))?.focus()
    })
  }

  function select(id: string) {
    setSelectedId(id)
    history.replaceState(history.state, '', `${window.location.pathname}${window.location.search}#${encodeURIComponent(id)}`)
    if (!isWide()) {
      void loadDetail()
      focusDetail.current = true
      setMobileDetail(true)
    }
  }

  function backToList() {
    backFocus.current = selected?.job.id ?? null
    setMobileDetail(false)
  }

  // After "Back to the list" the list is visible again: return focus to the card that was open.
  useEffect(() => {
    const id = backFocus.current
    if (mobileDetail || !id) return
    backFocus.current = null
    const el = document.querySelector<HTMLElement>(`[data-job-id="${CSS.escape(id)}"]`)
    el?.scrollIntoView({ block: 'center' })
    el?.focus()
  }, [mobileDetail])

  function onHide(job: ListJob, index: number) {
    const wasHidden = job.id in hidden
    const neighbour = ranked[index + 1]?.job.id ?? ranked[index - 1]?.job.id
    if (wasHidden) {
      setHidden((h) => unhideJob(h, job.id))
      showToast(t('toast.unhidden', { title: job.title }), () => setHidden((h) => hideJob(h, job)))
    } else {
      setHidden((h) => hideJob(h, job))
      showToast(t('toast.hidden', { title: job.title }), () => setHidden((h) => unhideJob(h, job.id)))
    }
    if (selected?.job.id === job.id && neighbour) setSelectedId(neighbour)
    focusCard(neighbour)
  }

  function onSave(job: ListJob, score: number) {
    const was = isSaved(tracker, job.id)
    setTracker((tr) => toggleSaved(tr, job, score))
    showToast(was ? t('toast.unsaved', { title: job.title }) : t('toast.saved', { title: job.title }), () => setTracker((tr) => toggleSaved(tr, job, score)))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    setSelectedId(null)
    update({ q: what, where })
    void load(what, where)
  }

  function resetSearch() {
    setWhat(DEFAULT_LIST.q)
    setWhere(DEFAULT_LIST.where)
    update({ q: DEFAULT_LIST.q, where: DEFAULT_LIST.where })
    void load(DEFAULT_LIST.q, DEFAULT_LIST.where)
  }

  function closeGuide() {
    setOnboarding({ done: true })
    setGuideOpen(false)
  }

  const changed = changedFilters(state)
  const showGuide = guideOpen || (onboardingLoaded && !onboarding.done)
  const input = 'w-full rounded-[14px] border border-line-strong/60 bg-panel px-4 py-2.5 text-fg placeholder:text-dim focus:border-accent focus:outline-none'
  const selectCls = 'rounded-[14px] border border-line-strong/60 bg-panel px-3 py-2 text-sm text-fg focus:border-accent focus:outline-none'
  const listOnly = mobileDetail ? 'max-lg:hidden' : ''
  const noJobsAtAll = !loading && !failed && listed && items.length === 0
  const primary = 'mt-4 rounded-full bg-accent px-5 py-2 text-sm font-bold text-on-accent hover:bg-accent-hover'
  const link = 'text-accent underline decoration-accent/40 hover:decoration-accent'
  const quiet = 'font-semibold text-soft underline decoration-line-strong/60 underline-offset-2 hover:text-fg hover:decoration-fg'

  return (
    <div className="px-6 pb-24 pt-6 md:px-10">
      <h1 className="text-3xl font-extrabold md:text-4xl">{t('nav.jobs')}</h1>
      {/* Who the list is ranked for, with one main action: a first-time visitor
          gets "Use your resume"; once they have a profile of their own, the
          switch between it and the sample takes its place (the resume stays on
          the Profile page). Both are 36 px tall, so on a wide screen the swap
          does not move the list. Kept tight: on a phone the first card's Save
          must stay on screen (S-34). */}
      <div className="mt-2 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-soft" data-testid="ranked-for">
        <span aria-live="polite" className="font-bold text-fg tabular-nums">
          {listed ? t('list.count', { n: ranked.length }) : t('list.loading')}
        </span>
        {hasOwn ? (
          <span role="group" aria-label={t('list.scoreFor')} className="inline-flex h-9 items-center rounded-full bg-panel p-1 shadow-card" data-testid="score-for">
            {(['me', 'sample'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={scoreFor === v}
                data-score-for={v}
                onClick={() => setScoreFor(v)}
                className={`h-7 rounded-full px-3 font-semibold transition-colors ${scoreFor === v ? 'bg-accent text-on-accent' : 'text-soft hover:text-fg'}`}
              >
                {t(v === 'me' ? 'list.forYou' : 'list.forSample')}
              </button>
            ))}
          </span>
        ) : (
          <>
            <span>{t('list.rankedFor', { who: t('list.sampleProfile') })}</span>
            <Link
              href="/profile#resume"
              className="inline-flex h-9 items-center rounded-full bg-accent px-4 font-bold text-on-accent hover:bg-accent-hover"
              data-testid="use-resume"
            >
              {t('list.useResume')}
            </Link>
          </>
        )}
      </div>
      {/* Settings, quieter and on their own line. Minimum pay stays a visible
          field (not behind a menu), so changing it is still one field away. */}
      <div role="group" aria-label={t('list.settings')} className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-soft" data-testid="list-settings">
        <Link href="/profile" className={quiet}>
          {t('list.editProfile')}
        </Link>
        <button type="button" onClick={() => setGuideOpen(true)} className={quiet} data-testid="open-guide">
          {t('list.howScore')}
        </button>
        {/* The profile's minimum pay, where it is used: it sets the pay part and the pay blocker. */}
        <label className="flex items-center gap-2">
          {t('list.minPay')}
          <input
            type="number"
            min={0}
            step={5000}
            inputMode="numeric"
            value={profile.minSalary ?? ''}
            onChange={(e) => {
              const minSalary = minSalaryFromInput(e.target.value)
              setOwn((p) => ({ ...p, minSalary }))
              setScoreFor('me')
            }}
            className="h-7 w-28 rounded-full border border-line-strong/60 bg-panel px-3 text-[13px] text-fg tabular-nums focus:border-accent focus:outline-none"
            data-testid="jobs-min-salary"
          />
        </label>
      </div>

      <div className={listOnly}>
        <form onSubmit={submit} className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-[2fr_1.3fr_auto] md:gap-3" role="search">
          <label className="block">
            <span className="sr-only">{t('search.what')}</span>
            <input className={input} value={what} onChange={(e) => setWhat(e.target.value)} placeholder={t('search.what')} name="what" />
          </label>
          <label className="block">
            <span className="sr-only">{t('search.where')}</span>
            <input className={input} value={where} onChange={(e) => setWhere(e.target.value)} placeholder={t('search.where')} name="where" />
          </label>
          <button type="submit" className="rounded-full bg-accent px-7 py-2.5 font-bold text-on-accent hover:bg-accent-hover">
            {t('search.submit')}
          </button>
          {/* Phone only (below md): the filters and sort fold behind this
              button, next to Search, so the first job cards are in the first
              screen. It shows how many settings differ from the default. From
              md up the filters are always shown and the button is not there. */}
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="list-filters"
            onClick={() => setFiltersOpen((o) => !o)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-4 py-[9px] font-bold md:hidden ${
              changed > 0 ? 'border-accent bg-accent/10 text-accent' : 'border-line-strong/60 bg-panel text-soft hover:border-accent hover:text-accent'
            }`}
            data-testid="filters-toggle"
          >
            {t('filter.toggle')}
            {changed > 0 && (
              <>
                <span aria-hidden="true" className="tabular-nums">
                  · {changed}
                </span>
                <span className="sr-only">{t('filter.changed', { n: changed })}</span>
              </>
            )}
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`${reduced ? '' : 'transition-transform'} ${filtersOpen ? 'rotate-180' : ''}`}
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </form>

        <div
          id="list-filters"
          role="group"
          aria-label={t('filter.label')}
          className={`mt-3 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm text-soft ${filtersOpen ? '' : 'max-md:hidden'}`}
          data-testid="filters"
        >
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={state.remote} onChange={(e) => update({ remote: e.target.checked })} className="accent-[#1f4bff]" name="remote" />
            {t('search.remoteOnly')}
          </label>
          <label className="flex items-center gap-2">
            {t('search.minScore')}
            <select value={state.min} onChange={(e) => update({ min: Number(e.target.value) })} className={selectCls} name="min">
              {MIN_SCORES.map((n) => (
                <option key={n} value={n}>
                  {t(`min.${n}` as DictKey)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            {t('filter.sort')}
            <select value={state.sort} onChange={(e) => update({ sort: e.target.value as ListState['sort'] })} className={selectCls} name="sort">
              {SORTS.map((s) => (
                <option key={s} value={s}>
                  {t(`sort.${s}` as DictKey)}
                </option>
              ))}
            </select>
          </label>
          {hasFilters(state) && (
            <button type="button" onClick={() => update({ remote: false, min: 0 })} className={link} data-testid="clear-filters">
              {t('filter.clear')}
            </button>
          )}
        </div>

        <div role="group" aria-label={t('view.label')} className="mt-4 inline-flex max-w-full flex-wrap rounded-full bg-panel p-1 text-sm shadow-card" data-testid="views">
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={state.view === v}
              data-view={v}
              onClick={() => update({ view: v })}
              className={`whitespace-nowrap rounded-full px-3.5 py-1 font-semibold tabular-nums transition-colors ${state.view === v ? 'bg-accent text-on-accent' : 'text-soft hover:text-fg'}`}
            >
              {t(`view.${v}` as DictKey, { n: listed ? counts[v] : '…' })}
            </button>
          ))}
        </div>

        {data?.mode === 'live' && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-dim" data-testid="fetch-status">
            {data.fetchedAt && <span>{t('list.updated', { time: new Date(data.fetchedAt).toLocaleString(lang === 'ja' ? 'ja-JP' : 'en-CA') })}</span>}
            {data.fromCache && <span>· {t('list.cached')}</span>}
            {data.sources && data.sources.adzuna.status !== 'off' && (
              <span className={data.sources.adzuna.status === 'quota' ? 'text-warn' : ''}>
                ·{' '}
                {data.sources.adzuna.status === 'quota'
                  ? t('list.adzunaQuota')
                  : t('list.adzunaUsage', { used: data.sources.adzuna.used, limit: data.sources.adzuna.limit })}
              </span>
            )}
            {data.sources && data.sources.boards.failed.length > 0 && (
              <span>· {t('list.boardsFailed', { names: data.sources.boards.failed.join(', ') })}</span>
            )}
            <button
              type="button"
              onClick={() => void load(state.q, state.where, true)}
              disabled={loading}
              className="rounded-full border border-line-strong px-3 py-1 font-semibold text-soft hover:border-accent hover:text-accent disabled:opacity-50"
            >
              {t('list.refresh')}
            </button>
          </div>
        )}
      </div>

      {failed && !loading && (
        <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-card bg-warn-bg p-5 text-warn shadow-card" data-testid="error">
          <p>{t('list.error')}</p>
          <button type="button" onClick={() => void load(state.q, state.where)} className="rounded-full bg-warn px-4 py-1.5 text-sm font-bold text-on-accent">
            {t('error.retry')}
          </button>
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(320px,1fr)_minmax(0,1.6fr)]">
        <section className={`min-w-0 ${listOnly}`} aria-labelledby="job-list-heading">
          <h2 id="job-list-heading" tabIndex={-1} className="sr-only">
            {t('list.listLabel')}
          </h2>
          <ol className="space-y-3" data-testid="job-list" aria-busy={loading}>
            {loading && Array.from({ length: 5 }, (_, i) => <SkeletonCard key={i} />)}
            {!loading &&
              ranked.map(({ job, match }, index) => {
                const active = selected?.job.id === job.id
                const entry = tracker[job.id]
                const st = entry?.status
                const v = verdict(match.score)
                const isHidden = job.id in hidden
                const saveLabel = entry ? t('card.unsave', { title: job.title }) : t('card.save', { title: job.title })
                const hideLabel = isHidden ? t('card.unhide', { title: job.title }) : t('card.hide', { title: job.title })
                return (
                  // Cards slide to their new place when filters or the ranking change
                  // (transform only, so nothing else on the page shifts).
                  <m.li
                    key={job.id}
                    layout={motionReady ? 'position' : false}
                    initial={reduced ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ ...tween(MOTION.enterMs, reduced), layout: tween(MOTION.layoutMs, reduced) }}
                    className="relative"
                  >
                    <button
                      type="button"
                      onClick={() => select(job.id)}
                      onPointerDown={() => void loadDetail()}
                      aria-current={active ? 'true' : undefined}
                      data-job-id={job.id}
                      className={`flex w-full items-center gap-4 rounded-card bg-panel p-4 text-left shadow-card transition ${
                        active ? 'ring-2 ring-accent' : 'hover:ring-2 hover:ring-line'
                      }`}
                    >
                      <ScoreRing score={match.score} label={t('score.aria', { n: match.score })} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold">{job.title}</span>
                        <span className="block truncate text-sm text-soft">
                          {job.company} · {job.location}
                        </span>
                        <CardReasons reasons={match.reasons} />
                        <span className="mt-1.5 flex items-center gap-2 truncate text-xs text-dim">
                          <span className={`shrink-0 rounded-full px-2 py-0.5 font-bold ${VERDICT_TONE[v]}`}>{t(`verdict.${v}` as DictKey)}</span>
                          <span className="truncate tabular-nums">
                          {job.salaryMin ? formatCad(job.salaryMin, lang) + (job.salaryMax && job.salaryMax !== job.salaryMin ? `–${formatCad(job.salaryMax, lang)}` : '') : t('job.salaryNone')}
                          {st ? ` · ${t(`status.${st}` as DictKey)}` : ''}
                          </span>
                        </span>
                        <span aria-hidden="true" className={`block ${ACTION_ROW}`} />
                      </span>
                    </button>
                    <span className="absolute bottom-4 left-[88px] flex gap-2">
                      {entry && st !== 'saved' ? (
                        <span className={`${ACTION} border-transparent text-accent`}>
                          <BookmarkIcon filled />
                          <span aria-hidden="true">{t(`status.${st}` as DictKey)}</span>
                          <span className="sr-only">{t('card.tracked', { title: job.title, status: t(`status.${st}` as DictKey) })}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSave(job, match.score)}
                          aria-pressed={!!entry}
                          aria-label={saveLabel}
                          data-action="save"
                          className={`${ACTION} ${entry ? 'border-accent bg-accent/10 text-accent' : 'border-line-strong/60 text-soft hover:border-accent hover:text-accent'}`}
                        >
                          <BookmarkIcon filled={!!entry} />
                          {t(entry ? 'card.savedShort' : 'card.saveShort')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onHide(job, index)}
                        aria-label={hideLabel}
                        data-action={isHidden ? 'unhide' : 'hide'}
                        className={`${ACTION} border-line-strong/60 text-soft hover:border-accent hover:text-accent`}
                      >
                        <HideIcon undo={isHidden} />
                        {t(isHidden ? 'card.unhideShort' : 'card.hideShort')}
                      </button>
                    </span>
                  </m.li>
                )
              })}
          </ol>
          {/* Equal scores need a stated order: say how they were broken, only when the list has any. */}
          {!loading && state.sort === 'match' && hasScoreTies(ranked) && (
            <p className="mt-3 text-xs text-dim" data-testid="tie-note">
              {t('list.tieNote')}
            </p>
          )}

          {!loading && !failed && ranked.length === 0 && (
            <div className="rounded-card bg-panel p-6 text-soft shadow-card" data-testid="empty">
              {noJobsAtAll ? (
                <>
                  <p className="font-semibold text-fg">{t('empty.search', { q: state.q, where: state.where })}</p>
                  <p className="mt-1 text-sm">{t('empty.searchHint')}</p>
                  <button type="button" onClick={resetSearch} className={primary}>
                    {t('empty.resetSearch')}
                  </button>
                </>
              ) : state.view !== 'all' ? (
                <>
                  <p>{t(state.view === 'saved' ? 'empty.saved' : 'empty.hidden')}</p>
                  <button type="button" onClick={() => update({ view: 'all' })} className={primary}>
                    {t('empty.showAll')}
                  </button>
                </>
              ) : (
                <>
                  <p className="font-semibold text-fg">{t('list.empty')}</p>
                  <p className="mt-1 text-sm">{t('empty.filteredHint', { n: unfilteredAll })}</p>
                  <button type="button" onClick={() => update({ remote: false, min: 0 })} className={primary} data-testid="empty-clear">
                    {t('filter.clear')}
                  </button>
                </>
              )}
            </div>
          )}
        </section>

        <div id="detail" className={`min-w-0 lg:sticky lg:top-6 lg:self-start ${mobileDetail ? '' : 'max-lg:hidden'}`}>
          {mobileDetail && (
            <button
              type="button"
              onClick={backToList}
              className="mb-4 rounded-full bg-panel px-4 py-2 text-sm font-bold text-accent shadow-card hover:ring-2 hover:ring-accent lg:hidden"
              data-testid="back-to-list"
            >
              <span aria-hidden="true">← </span>
              {t('detail.back')}
            </button>
          )}
          {!showDetail ? null : selectedFull ? (
            <JobDetail
              key={selectedFull.job.id}
              job={selectedFull.job}
              match={selectedFull.match}
              profile={profile}
              analysisMode={analysisMode}
              tracker={tracker}
              onTracker={setTracker}
              onShown={onDetailShown}
            />
          ) : loading || (selected && !failed) ? (
            <DetailSkeleton />
          ) : (
            ranked.length > 0 && <p className="text-dim">{t('job.select')}</p>
          )}
        </div>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4" role="status" aria-live="polite">
        <AnimatePresence>
          {toast && (
            <m.div
              key={toast.id}
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: 8 }}
              transition={tween(MOTION.enterMs, reduced)}
              className="pointer-events-auto flex max-w-md items-center gap-3 rounded-full bg-fg px-5 py-3 text-sm text-white shadow-lg"
              data-testid="toast"
            >
              <span className="min-w-0 flex-1">{toast.text}</span>
              {toast.undo && (
                <button
                  type="button"
                  onClick={() => {
                    toast.undo?.()
                    setToast(null)
                  }}
                  className="rounded-full px-2 py-1 font-semibold text-[#b9c6ff] underline hover:text-white"
                  data-testid="undo"
                >
                  {t('toast.undo')}
                </button>
              )}
              <button type="button" onClick={() => setToast(null)} aria-label={t('toast.dismiss')} className="px-1 text-lg leading-none text-white/80 hover:text-white">
                ×
              </button>
            </m.div>
          )}
        </AnimatePresence>
      </div>

      {(showGuide || !onboardingLoaded) && <Onboarding onClose={closeGuide} prerender={!onboardingLoaded} />}
    </div>
  )
}
