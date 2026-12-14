'use client'
import { useEffect, useState } from 'react'
import { AdzunaBadge } from './adzuna-badge'
import { ScoreRing } from './score-ring'
import { useLang } from '@/lib/i18n'
import { formatCad, formatDate, type DictKey } from '@/lib/i18n-core'
import type { Analysis, AnalysisResult } from '@/lib/analyze'
import { benchmarkFor, compareSalary } from '@/lib/salary'
import { STATUSES, setStatus, type Tracker } from '@/lib/tracker'
import type { Job, MatchResult, Profile, TrackerStatus } from '@/lib/types'

type Props = {
  job: Job
  match: MatchResult
  profile: Profile
  analysisMode: 'claude' | 'demo'
  tracker: Tracker
  onTracker: (next: Tracker) => void
}

function Chips({ items, tone, testId }: { items: string[]; tone: 'on' | 'off'; testId: string }) {
  return (
    <ul className="flex flex-wrap gap-2" data-testid={testId}>
      {items.map((s) => (
        <li
          key={s}
          className={`rounded-full border px-3 py-1 text-sm ${tone === 'on' ? 'border-neon/60 bg-neon/10 text-neon' : 'border-line-strong text-soft'}`}
        >
          {s}
        </li>
      ))}
    </ul>
  )
}

function Section({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div>
      <h4 className="mb-1 font-mono text-xs uppercase tracking-wider text-dim">{title}</h4>
      <ul className="list-disc space-y-1 pl-5 text-[15px] text-soft marker:text-neon">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  )
}

export function JobDetail({ job, match, profile, analysisMode, tracker, onTracker }: Props) {
  const { t, lang } = useLang()
  const [result, setResult] = useState<AnalysisResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)

  const bench = benchmarkFor(job.title)
  const cmp = compareSalary(job, bench)
  const status = tracker[job.id]?.status

  async function analyze() {
    setLoading(true)
    setError(false)
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ job, profile, lang }),
      })
      if (!res.ok) throw new Error(String(res.status))
      setResult((await res.json()) as AnalysisResult)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  // Demo analysis is free, so run it as soon as a job or the language changes.
  // Live Claude analysis waits for the button.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset when the job or language changes
    setResult(null)
    if (analysisMode === 'demo') void analyze()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id, lang, analysisMode])

  const salary =
    job.salaryMin || job.salaryMax
      ? `${formatCad(job.salaryMin ?? job.salaryMax!, lang)}${job.salaryMax && job.salaryMax !== job.salaryMin ? ` – ${formatCad(job.salaryMax, lang)}` : ''}`
      : t('job.salaryNone')

  const a: Analysis | undefined = result?.analysis

  return (
    <article className="space-y-6" data-testid="job-detail">
      <header className="flex items-start gap-5">
        <ScoreRing score={match.score} size={76} label={t('job.match')} />
        <div className="min-w-0">
          <h2 className="text-2xl font-bold leading-tight md:text-3xl">{job.title}</h2>
          <p className="mt-1 text-soft">
            {job.company} · {job.location}
          </p>
          <p className="mt-1 font-mono text-xs text-dim">
            {t(`job.location.${match.location}` as DictKey)}
            {match.seniority.required ? ` · ${t('job.years', { n: match.seniority.required })}` : ''}
            {job.postedAt ? ` · ${t('job.posted', { date: formatDate(job.postedAt, lang) })}` : ''}
          </p>
          {match.flags.filter((f) => f !== 'noSkills').length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2">
              {match.flags
                .filter((f) => f !== 'noSkills')
                .map((f) => (
                  <li key={f} className={`rounded px-2 py-0.5 font-mono text-xs ${f === 'japanese' ? 'bg-neon text-ink' : 'border border-warn/50 text-warn'}`}>
                    {t(`flag.${f}` as DictKey)}
                  </li>
                ))}
            </ul>
          )}
        </div>
      </header>

      <section className="grid gap-4 rounded-2xl border border-line bg-panel p-5 sm:grid-cols-2">
        <div>
          <h3 className="font-mono text-xs uppercase tracking-wider text-dim">{t('job.salary')}</h3>
          <p className="mt-1 text-lg font-semibold" data-testid="salary">
            {salary}
            {job.salaryPredicted && <span className="ml-2 font-mono text-xs text-dim">({t('job.salaryEstimated')})</span>}
          </p>
          {cmp && (
            <p className={`mt-1 inline-block rounded px-2 py-0.5 text-sm ${cmp === 'below' ? 'text-warn' : cmp === 'above' ? 'bg-neon text-ink' : 'text-soft'}`}>
              {t(`job.cmp.${cmp}` as DictKey)}
            </p>
          )}
        </div>
        {bench && (
          <div data-testid="benchmark">
            <h3 className="font-mono text-xs uppercase tracking-wider text-dim">
              {t('job.benchmark', { scope: bench.scope === 'British Columbia' ? 'BC' : 'Canada', occupation: bench.occupation })}
            </h3>
            <p className="mt-1 text-sm text-soft">
              {t('job.benchmarkRange', { p25: formatCad(bench.p25, lang), p75: formatCad(bench.p75, lang), median: formatCad(bench.median, lang) })}
            </p>
            <p className="mt-1 font-mono text-xs text-dim">Job Bank · n={bench.count}</p>
          </div>
        )}
      </section>

      <section className="space-y-4">
        {match.matched.length > 0 && (
          <div>
            <h3 className="mb-2 font-mono text-xs uppercase tracking-wider text-dim">{t('job.matched')}</h3>
            <Chips items={match.matched} tone="on" testId="matched-skills" />
          </div>
        )}
        {match.missing.length > 0 && (
          <div>
            <h3 className="mb-2 font-mono text-xs uppercase tracking-wider text-dim">{t('job.missing')}</h3>
            <Chips items={match.missing} tone="off" testId="missing-skills" />
          </div>
        )}
        {match.flags.includes('noSkills') && <p className="text-sm text-dim">{t('job.noSkills')}</p>}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5" data-testid="analysis">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">{t('analysis.title')}</h3>
          {analysisMode === 'claude' && !result && (
            <button
              type="button"
              onClick={analyze}
              disabled={loading}
              className="rounded-full bg-neon px-4 py-1.5 text-sm font-semibold text-ink hover:bg-neon-hover disabled:opacity-60"
            >
              {loading ? t('analysis.running') : t('analysis.run')}
            </button>
          )}
        </div>
        {loading && analysisMode === 'demo' && <p className="text-sm text-dim">{t('analysis.running')}</p>}
        {error && <p className="text-sm text-warn">{t('analysis.error')}</p>}
        {a && (
          <div className="space-y-4">
            <p className="text-[15px] leading-relaxed text-fg" data-testid="summary">
              {a.summary}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Section title={t('analysis.fit')} items={a.fit} />
              <Section title={t('analysis.gaps')} items={a.gaps} />
              <Section title={t('analysis.mustHaves')} items={a.mustHaves} />
              <Section title={t('analysis.niceToHaves')} items={a.niceToHaves} />
              <Section title={t('analysis.questions')} items={a.questions} />
            </div>
            <p className="font-mono text-xs text-dim">
              {result?.mode === 'claude' ? t('analysis.claudeNote', { model: result.model ?? 'Claude' }) : t('analysis.demoNote')}
            </p>
          </div>
        )}
      </section>

      <section className="flex flex-wrap items-center gap-2" aria-label={t('nav.tracker')}>
        {STATUSES.map((s: TrackerStatus) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            data-status={s}
            onClick={() => onTracker(setStatus(tracker, job, s, match.score))}
            className={`rounded-full border px-3 py-1 text-sm transition-colors ${
              status === s ? 'border-neon bg-neon text-ink' : 'border-line-strong text-soft hover:border-neon hover:text-fg'
            }`}
          >
            {t(`status.${s}` as DictKey)}
          </button>
        ))}
        {job.url && (
          <a
            href={job.url}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto rounded-full border border-neon px-4 py-1.5 text-sm font-semibold text-neon hover:bg-neon hover:text-ink"
          >
            {t('job.apply')} ↗
          </a>
        )}
      </section>

      {(job.source === 'greenhouse' || job.source === 'lever' || job.source === 'ashby' || job.source === 'manual') && (
        <p className="text-xs text-dim" data-testid="job-source">
          {t(`job.source.${job.source}` as DictKey)}
        </p>
      )}
      {job.source === 'adzuna' && (
        <p className="flex items-center gap-2 text-xs text-dim">
          <AdzunaBadge label={t('footer.adzuna')} />
        </p>
      )}

      <details className="rounded-2xl border border-line p-5 text-sm text-soft">
        <summary className="cursor-pointer font-mono text-xs uppercase tracking-wider text-dim">{t('job.posting')}</summary>
        <p className="mt-3 whitespace-pre-line leading-relaxed">{job.description}</p>
      </details>
    </article>
  )
}
