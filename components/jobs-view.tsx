'use client'
import { m } from 'motion/react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { JobDetail } from './job-detail'
import { Still, useStill } from './motion-provider'
import { ScoreRing } from './score-ring'
import { useLang } from '@/lib/i18n'
import { formatCad, type DictKey } from '@/lib/i18n-core'
import type { JobsResponse } from '@/lib/jobs'
import { scoreJob } from '@/lib/match'
import { MOTION, tween } from '@/lib/motion'
import { useProfile, useTracker } from '@/lib/store'
import type { Job } from '@/lib/types'

export function JobsView() {
  const { t, lang } = useLang()
  const [profile] = useProfile()
  const [tracker, setTracker] = useTracker()
  const [what, setWhat] = useState('developer')
  const [where, setWhere] = useState('Vancouver')
  const [data, setData] = useState<JobsResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [remoteOnly, setRemoteOnly] = useState(false)
  const [minScore, setMinScore] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [analysisMode, setAnalysisMode] = useState<'claude' | 'demo' | null>(null)
  const reducedMotion = useStill()
  // The first list and detail render in their final state (nothing to wait for,
  // nothing competing with the first paint); motion starts once the browser is idle.
  const [motionReady, setMotionReady] = useState(false)
  const reduced = reducedMotion || !motionReady

  async function load(w: string, l: string, refresh = false) {
    setLoading(true)
    setFailed(false)
    try {
      const params = new URLSearchParams({ what: w, where: l })
      if (refresh) params.set('refresh', '1')
      const res = await fetch(`/api/jobs?${params}`)
      const json = (await res.json()) as JobsResponse
      setData(json)
      setFailed(Boolean(json.error))
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch on mount
    void load('developer', 'Vancouver')
    fetch('/api/config')
      .then((r) => r.json())
      .then((c) => setAnalysisMode(c.analysis === 'claude' ? 'claude' : 'demo'))
      .catch(() => setAnalysisMode('claude')) // unknown: never auto-run, wait for a click
    const fromHash = window.location.hash.slice(1)
    if (fromHash) setSelectedId(decodeURIComponent(fromHash))
  }, [])

  useEffect(() => {
    if (!data || motionReady) return
    if (typeof requestIdleCallback !== 'function') {
      const t = setTimeout(() => setMotionReady(true), 200)
      return () => clearTimeout(t)
    }
    const id = requestIdleCallback(() => setMotionReady(true), { timeout: 1500 })
    return () => cancelIdleCallback(id)
  }, [data, motionReady])

  const ranked = useMemo(() => {
    const jobs: Job[] = data?.jobs ?? []
    return jobs
      .map((job) => ({ job, match: scoreJob(job, profile) }))
      .filter(({ job, match }) => match.score >= minScore && (!remoteOnly || job.remote))
      .sort((a, b) => b.match.score - a.match.score)
  }, [data, profile, minScore, remoteOnly])

  const selected = ranked.find((r) => r.job.id === selectedId) ?? ranked[0]

  function select(id: string) {
    setSelectedId(id)
    history.replaceState(null, '', `#${encodeURIComponent(id)}`)
    if (window.innerWidth < 1024) document.getElementById('detail')?.scrollIntoView({ behavior: 'smooth' })
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    setSelectedId(null)
    void load(what, where)
  }

  const input = 'w-full rounded-xl border border-line bg-panel px-4 py-2.5 text-fg placeholder:text-dim focus:border-accent focus:outline-none'

  return (
    <div className="px-6 pb-16 pt-6 md:px-10">
      <h1 className="cursor-mark text-4xl font-extrabold tracking-tighter md:text-6xl">{t('nav.jobs')}</h1>
      <p className="mt-3 font-mono text-sm text-dim">
        {data ? `${t('list.count', { n: ranked.length })} · ${t('list.sortedBy')} · ${profile.headline}` : t('list.loading')}
      </p>

      <form onSubmit={submit} className="mt-6 grid gap-3 md:grid-cols-[2fr_1.3fr_auto]" role="search">
        <label className="block">
          <span className="sr-only">{t('search.what')}</span>
          <input className={input} value={what} onChange={(e) => setWhat(e.target.value)} placeholder={t('search.what')} name="what" />
        </label>
        <label className="block">
          <span className="sr-only">{t('search.where')}</span>
          <input className={input} value={where} onChange={(e) => setWhere(e.target.value)} placeholder={t('search.where')} name="where" />
        </label>
        <button type="submit" className="rounded-xl bg-accent px-6 py-2.5 font-semibold text-on-accent hover:bg-accent-hover">
          {t('search.submit')}
        </button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-5 text-sm text-soft">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={remoteOnly} onChange={(e) => setRemoteOnly(e.target.checked)} className="accent-[#1f4bff]" />
          {t('search.remoteOnly')}
        </label>
        <label className="flex items-center gap-2">
          {t('search.minScore')}
          <input type="range" min={0} max={90} step={10} value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} className="accent-[#1f4bff]" />
          <span className="w-8 font-mono">{minScore}</span>
        </label>
      </div>

      {data?.mode === 'live' && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-dim" data-testid="fetch-status">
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
            onClick={() => void load(what, where, true)}
            disabled={loading}
            className="rounded-full border border-line-strong px-3 py-1 text-soft hover:border-accent hover:text-accent disabled:opacity-50"
          >
            {t('list.refresh')}
          </button>
        </div>
      )}

      {failed && <p className="mt-6 rounded-xl border border-warn/50 p-4 text-warn">{t('list.error')}</p>}

      <Still when={!motionReady}>
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(320px,1fr)_minmax(0,1.6fr)]">
          <ol className="min-w-0 space-y-3" data-testid="job-list" aria-busy={loading}>
            {!loading && ranked.length === 0 && !failed && <li className="text-dim">{t('list.empty')}</li>}
            {ranked.map(({ job, match }) => {
              const active = selected?.job.id === job.id
              const st = tracker[job.id]?.status
              return (
                // Cards slide to their new place when filters or the ranking change
                // (transform only, so nothing else on the page shifts).
                <m.li
                  key={job.id}
                  layout={motionReady ? 'position' : false}
                  initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ ...tween(MOTION.enterMs, reduced), layout: tween(MOTION.layoutMs, reduced) }}
                >
                  <button
                    type="button"
                    onClick={() => select(job.id)}
                    aria-current={active ? 'true' : undefined}
                    data-job-id={job.id}
                    className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition ${
                      active ? 'border-accent bg-panel shadow-[0_6px_24px_-12px_rgba(31,75,255,0.45)]' : 'border-line bg-panel/60 hover:border-line-strong'
                    }`}
                  >
                    <ScoreRing score={match.score} label={t('job.match')} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{job.title}</span>
                      <span className="block truncate text-sm text-soft">
                        {job.company} · {job.location}
                      </span>
                      <span className="mt-1 block font-mono text-xs text-dim">
                        {job.salaryMin ? formatCad(job.salaryMin, lang) + (job.salaryMax && job.salaryMax !== job.salaryMin ? `–${formatCad(job.salaryMax, lang)}` : '') : t('job.salaryNone')}
                        {st ? ` · ${t(`status.${st}` as DictKey)}` : ''}
                      </span>
                    </span>
                  </button>
                </m.li>
              )
            })}
          </ol>
          <div id="detail" className="min-w-0 lg:sticky lg:top-6 lg:self-start">
            {selected && analysisMode ? (
              <JobDetail
                key={selected.job.id}
                job={selected.job}
                match={selected.match}
                profile={profile}
                analysisMode={analysisMode}
                tracker={tracker}
                onTracker={setTracker}
              />
            ) : (
              !loading && <p className="text-dim">{t('job.select')}</p>
            )}
          </div>
        </div>
      </Still>
    </div>
  )
}
