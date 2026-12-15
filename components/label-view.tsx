'use client'
import { useEffect, useMemo, useState } from 'react'
import { blindAgreement, blindExportCsv, blindExportJson, blindOrder, setBlindLabel, type BlindLabel } from '@/lib/blind-label'
import { useLang } from '@/lib/i18n'
import type { DictKey } from '@/lib/i18n-core'
import type { JobsResponse } from '@/lib/jobs'
import { DEFAULT_LIST } from '@/lib/list-state'
import { APPLY_THRESHOLD, scoreJob } from '@/lib/match'
import { useActiveProfile, useBlindLabels } from '@/lib/store'
import type { Job } from '@/lib/types'

const BUTTON = 'rounded-full border-2 px-5 py-2 text-sm font-bold transition-colors'
const QUIET = 'rounded-full border border-line-strong/60 bg-panel px-4 py-1.5 text-sm font-bold text-soft hover:border-accent hover:text-accent'

/** Date for the file name, read when the button is pressed. */
const today = () => new Date().toISOString().slice(0, 10)

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Blind labelling: postings show only title, company and description; the
 * visitor marks Apply or Skip. No score is computed until they ask to reveal
 * the agreement, so nothing on screen can steer a label.
 */
export function LabelView() {
  const { t } = useLang()
  const [labels, setLabels, loaded] = useBlindLabels()
  const { profile } = useActiveProfile()
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [failed, setFailed] = useState(false)
  // null until the visitor moves: then the view starts at the first posting without a label.
  const [picked, setIndex] = useState<number | null>(null)
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    let alive = true
    const params = new URLSearchParams({ what: DEFAULT_LIST.q, where: DEFAULT_LIST.where })
    fetch(`/api/jobs?${params}`)
      .then((r) => r.json() as Promise<JobsResponse>)
      .then((data) => {
        if (alive) setJobs(blindOrder(data.jobs ?? []))
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [])

  const list = jobs ?? []
  const firstOpen = loaded ? list.findIndex((j) => !labels[j.id]) : 0
  const index = picked ?? Math.max(0, firstOpen)
  const job = list[index]
  const done = list.filter((j) => labels[j.id]).length
  const labelled = Object.values(labels)

  const agreement = useMemo(
    () => (revealed ? blindAgreement(Object.values(labels).map((e) => ({ id: e.job.id, title: e.job.title, label: e.label, score: scoreJob({ ...e.job, source: 'manual', salaryPredicted: false, contractType: null, postedAt: '' }, profile).score }))) : null),
    [revealed, labels, profile],
  )

  function mark(label: BlindLabel) {
    if (!job) return
    const next = setBlindLabel(labels, job, label)
    setLabels(next)
    if (next[job.id]) {
      // Go on to the next posting without a label, if any.
      const after = list.findIndex((j, i) => i > index && !next[j.id])
      const before = list.findIndex((j) => !next[j.id])
      const to = after >= 0 ? after : before
      setIndex(to >= 0 ? to : index)
    } else setIndex(index)
  }

  const pct = (x: number) => Math.round(x * 100)

  return (
    <div className="px-6 pb-16 pt-6 md:px-10" data-testid="blind-view">
      <h1 className="text-3xl font-extrabold md:text-4xl">{t('blind.title')}</h1>
      <p className="mt-2 max-w-3xl text-sm text-soft">{t('blind.subtitle')}</p>

      {failed ? (
        <p role="alert" className="mt-6 rounded-card bg-warn-bg p-5 text-warn shadow-card">
          {t('blind.error')}
        </p>
      ) : !jobs ? (
        <p className="mt-6 text-soft" aria-live="polite">
          {t('blind.loading')}
        </p>
      ) : !job ? (
        <p className="mt-6 text-soft">{t('blind.empty')}</p>
      ) : (
        <>
          <p className="mt-6 text-sm font-bold text-soft tabular-nums" data-testid="blind-progress" aria-live="polite">
            {t('blind.progress', { done, n: list.length })}
          </p>
          <article className="mt-3 max-w-3xl rounded-card bg-panel p-5 shadow-card md:p-6" data-testid="blind-card" data-job={job.id} aria-labelledby="blind-job-title">
            <p className="text-xs font-semibold text-dim tabular-nums">{t('blind.posting', { i: index + 1, n: list.length })}</p>
            <h2 id="blind-job-title" className="mt-1 text-xl font-extrabold">
              {job.title}
            </h2>
            <p className="text-sm text-soft">{job.company}</p>
            <p className="mt-4 max-h-[50vh] overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-fg" data-testid="blind-description" tabIndex={0}>
              {job.description}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {(['apply', 'skip'] as BlindLabel[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={labels[job.id]?.label === l}
                  data-label={l}
                  onClick={() => mark(l)}
                  className={`${BUTTON} ${
                    labels[job.id]?.label === l ? (l === 'apply' ? 'border-accent bg-accent text-on-accent' : 'border-warn bg-warn text-on-accent') : 'border-line-strong/60 bg-panel text-fg hover:border-accent'
                  }`}
                >
                  {t(`blind.${l}` as DictKey)}
                </button>
              ))}
              <span className="ml-auto flex gap-2">
                <button type="button" className={QUIET} onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0}>
                  {t('blind.prev')}
                </button>
                <button type="button" className={QUIET} onClick={() => setIndex(Math.min(list.length - 1, index + 1))} disabled={index === list.length - 1}>
                  {t('blind.next')}
                </button>
              </span>
            </div>
          </article>
          {done === list.length && <p className="mt-3 text-sm font-semibold text-accent">{t('blind.done')}</p>}
        </>
      )}

      <section className="mt-8 max-w-3xl" aria-label={t('blind.exportJson')}>
        <p className="text-xs text-dim">{t('blind.saved')}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={QUIET} disabled={!labelled.length} onClick={() => download(`blind-labels-${today()}.json`, 'application/json', blindExportJson(labels))} data-testid="export-json">
            {t('blind.exportJson')}
          </button>
          <button type="button" className={QUIET} disabled={!labelled.length} onClick={() => download(`blind-labels-${today()}.csv`, 'text/csv', blindExportCsv(labels))} data-testid="export-csv">
            {t('blind.exportCsv')}
          </button>
          <button
            type="button"
            className="rounded-full px-3 py-1.5 text-sm font-semibold text-dim underline hover:text-fg"
            disabled={!labelled.length}
            onClick={() => {
              setLabels({})
              setRevealed(false)
              setIndex(0)
            }}
          >
            {t('blind.clear')}
          </button>
        </div>
      </section>

      <section className="mt-8 max-w-3xl rounded-card bg-panel p-5 shadow-card md:p-6" data-testid="blind-reveal">
        {!agreement ? (
          <>
            <button type="button" onClick={() => setRevealed(true)} disabled={!labelled.length} className="rounded-full bg-accent px-5 py-2 text-sm font-bold text-on-accent hover:bg-accent-hover disabled:opacity-60" data-testid="reveal">
              {t('blind.reveal')}
            </button>
            {!labelled.length && <p className="mt-2 text-sm text-dim">{t('blind.revealNeed')}</p>}
          </>
        ) : (
          <>
            <h2 className="text-lg font-extrabold">{t('blind.revealTitle')}</h2>
            <p className="mt-1 text-sm text-soft">{t('blind.revealNote', { t: APPLY_THRESHOLD })}</p>
            <ul className="mt-3 space-y-1 text-sm font-semibold tabular-nums" data-testid="blind-metrics">
              <li data-metric="accuracy" className="text-xl font-extrabold text-accent">
                {t('blind.accuracy', { t: agreement.threshold, pct: pct(agreement.accuracy), ok: agreement.n - agreement.disagree.length, n: agreement.n })}
              </li>
              <li data-metric="all-skip">{t('blind.allSkip', { pct: pct(agreement.allSkip) })}</li>
              <li data-metric="auc">{agreement.auc === null ? t('blind.aucNone') : t('blind.auc', { auc: agreement.auc.toFixed(2) })}</li>
            </ul>
            {agreement.disagree.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm text-warn" data-testid="blind-disagree">
                {agreement.disagree.slice(0, 5).map((d) => (
                  <li key={d.id}>{t('blind.disagree', { title: d.title, label: t(`blind.${d.label}` as DictKey), score: d.score })}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  )
}
