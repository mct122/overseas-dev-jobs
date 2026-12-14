'use client'
import { m } from 'motion/react'
import { useEffect, useState } from 'react'
import { AdzunaBadge } from './adzuna-badge'
import { useStill } from './motion-provider'
import { ScoreExplainer } from './score-explainer'
import { ScoreRing } from './score-ring'
import { useLang } from '@/lib/i18n'
import { formatCad, formatDate, type DictKey } from '@/lib/i18n-core'
import type { Analysis, AnalysisResult } from '@/lib/analyze'
import { togglePref, type Pref } from '@/lib/preferences'
import { BLOCKER_PENALTY, WEIGHTS } from '@/lib/match'
import { chipDelayMs, fillFraction, MOTION, tween } from '@/lib/motion'
import { benchmarkFor, benchmarkQuality, compareSalary, RELIABLE_COUNT } from '@/lib/salary'
import { usePrefs } from '@/lib/store'
import { STATUSES, setStatus, type Tracker } from '@/lib/tracker'
import type { Job, MatchResult, Profile, TrackerStatus } from '@/lib/types'

type Props = {
  job: Job
  match: MatchResult
  profile: Profile
  /** null until known: then nothing runs by itself and no button is offered yet. */
  analysisMode: 'claude' | 'demo' | null
  tracker: Tracker
  onTracker: (next: Tracker) => void
  /** Called once after the detail is first on screen. */
  onShown?: () => void
}

/** Skill chips fade in one after another (short stagger, all done within 300 ms). */
function Chips({ items, tone, testId, offset = 0 }: { items: string[]; tone: 'on' | 'off'; testId: string; offset?: number }) {
  const reduced = useStill()
  return (
    <ul className="flex flex-wrap gap-2" data-testid={testId}>
      {items.map((s, i) => (
        <m.li
          key={s}
          initial={reduced ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={tween(MOTION.chipMs, reduced, chipDelayMs(offset + i, reduced))}
          className={`rounded-full border px-3 py-1 text-sm ${tone === 'on' ? 'border-accent/60 bg-accent/10 text-accent' : 'border-line-strong text-soft'}`}
        >
          {s}
        </m.li>
      ))}
    </ul>
  )
}

/** Score breakdown bar that slides out to its value (a transform inside a clipped track, so no layout shift). */
function Bar({ value, max }: { value: number; max: number }) {
  const reduced = useStill()
  const f = fillFraction(value, max)
  return (
    <div className="mt-1 h-1 overflow-hidden rounded bg-line" aria-hidden="true">
      <m.div
        className="h-1 w-full rounded bg-accent"
        initial={reduced ? false : { x: '-100%' }}
        animate={{ x: `${(f - 1) * 100}%` }}
        transition={tween(MOTION.barMs, reduced)}
        data-fill={f.toFixed(3)}
      />
    </div>
  )
}

function Section({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div>
      <h4 className="mb-1 font-mono text-xs uppercase tracking-wider text-dim">{title}</h4>
      <ul className="list-disc space-y-1 pl-5 text-[15px] text-soft marker:text-accent">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  )
}

export function JobDetail({ job, match, profile, analysisMode, tracker, onTracker, onShown }: Props) {
  const { t, lang } = useLang()
  useEffect(() => {
    onShown?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per mounted job
  }, [])
  const [result, setResult] = useState<AnalysisResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)

  const bench = benchmarkFor(job.title)
  const quality = bench ? benchmarkQuality(bench) : null
  const cmp = compareSalary(job, bench)
  const status = tracker[job.id]?.status
  const [prefs, setPrefs] = usePrefs()
  const pref = prefs[job.id]?.pref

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
    <article className="space-y-6" data-testid="job-detail" aria-labelledby="detail-title">
      <header className="flex items-start gap-5">
        <ScoreRing score={match.score} size={76} label={t('score.aria', { n: match.score })} />
        <div className="min-w-0">
          <h2 id="detail-title" tabIndex={-1} className="text-2xl font-bold leading-tight focus:outline-none md:text-3xl">
            {job.title}
          </h2>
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
                  <li key={f} className={`rounded px-2 py-0.5 font-mono text-xs ${f === 'japanese' ? 'bg-accent text-on-accent' : 'border border-warn/50 text-warn'}`}>
                    {t(`flag.${f}` as DictKey)}
                  </li>
                ))}
            </ul>
          )}
        </div>
      </header>

      <ScoreExplainer job={job} match={match} />

      <section className="rounded-2xl border border-line bg-panel p-5" data-testid="breakdown">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-mono text-xs uppercase tracking-wider text-dim">{t('job.breakdown')}</h3>
          <span className="font-mono text-xs text-dim">{t(`job.level.${match.seniority.level}` as DictKey)}</span>
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ['skills', WEIGHTS.skills],
              ['location', WEIGHTS.location],
              ['level', WEIGHTS.level],
              ['pay', WEIGHTS.pay],
            ] as const
          ).map(([k, max]) => (
            <div key={k}>
              <dt className="text-xs text-dim">{t(`job.part.${k}` as DictKey)}</dt>
              <dd className="mt-0.5 font-mono text-sm text-fg" data-part={k}>
                {match.breakdown[k]}
                <span className="text-dim"> / {max}</span>
              </dd>
              <Bar value={match.breakdown[k]} max={max} />
            </div>
          ))}
        </dl>
        {match.breakdown.japanese > 0 && (
          <p className="mt-3 font-mono text-xs text-accent">
            + {match.breakdown.japanese} {t('job.part.japanese')}
          </p>
        )}
        {match.blockers.length > 0 && (
          <div className="mt-3" data-testid="blockers">
            <p className="font-mono text-xs text-warn">{t('job.blockers', { n: BLOCKER_PENALTY })}</p>
            <ul className="mt-1 space-y-0.5 font-mono text-xs text-warn">
              {match.blockers.map((b) => (
                <li key={b} data-blocker={b}>
                  − {BLOCKER_PENALTY} {t(`blocker.${b}` as DictKey)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="flex flex-wrap items-center gap-2" aria-label={t('pref.question')} data-testid="pref">
        <span className="mr-1 text-sm text-soft">{t('pref.question')}</span>
        {(['yes', 'no'] as Pref[]).map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={pref === p}
            data-pref={p}
            onClick={() => setPrefs((prev) => togglePref(prev, job, p))}
            className={`rounded-full border px-3 py-1 text-sm transition-colors ${
              pref === p
                ? p === 'yes'
                  ? 'border-accent bg-accent text-on-accent'
                  : 'border-warn bg-warn text-on-accent'
                : 'border-line-strong text-soft hover:border-accent hover:text-fg'
            }`}
          >
            {t(`pref.${p}` as DictKey)}
          </button>
        ))}
      </section>

      <section className="grid gap-4 rounded-2xl border border-line bg-panel p-5 sm:grid-cols-2">
        <div>
          <h3 className="font-mono text-xs uppercase tracking-wider text-dim">{t('job.salary')}</h3>
          <p className="mt-1 text-lg font-semibold" data-testid="salary">
            {salary}
            {job.salaryPredicted && <span className="ml-2 font-mono text-xs text-dim">({t('job.salaryEstimated')})</span>}
          </p>
          {cmp && (
            <p className={`mt-1 inline-block rounded px-2 py-0.5 text-sm ${cmp === 'below' ? 'text-warn' : cmp === 'above' ? 'bg-accent text-on-accent' : 'text-soft'}`}>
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
            <p className={`mt-1 font-mono text-xs ${quality === 'reliable' ? 'text-dim' : 'text-warn'}`} data-testid="benchmark-count" data-quality={quality}>
              {quality === 'reliable'
                ? `Job Bank · n=${bench.count}`
                : quality === 'reference'
                  ? t('job.benchmarkReference', { n: bench.count, min: RELIABLE_COUNT })
                  : t('job.benchmarkNational', { n: bench.count })}
            </p>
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
            <Chips items={match.missing} tone="off" testId="missing-skills" offset={match.matched.length} />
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
              className="rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-60"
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
              status === s ? 'border-accent bg-accent text-on-accent' : 'border-line-strong text-soft hover:border-accent hover:text-fg'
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
            className="ml-auto rounded-full border border-accent px-4 py-1.5 text-sm font-semibold text-accent hover:bg-accent hover:text-on-accent"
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
