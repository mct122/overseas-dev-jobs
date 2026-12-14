'use client'
import Link from 'next/link'
import { useLang } from '@/lib/i18n'
import { formatDate, type DictKey } from '@/lib/i18n-core'
import { useTracker } from '@/lib/store'
import { pipeline, removeEntry, setNote, setStatus, STATUSES } from '@/lib/tracker'
import type { TrackerStatus } from '@/lib/types'

export function TrackerView() {
  const { t, lang } = useLang()
  const [tracker, setTracker, loaded] = useTracker()
  const counts = pipeline(tracker)
  const entries = Object.values(tracker).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  return (
    <div className="px-6 pb-16 pt-6 md:px-10">
      <h1 className="text-3xl font-extrabold md:text-4xl">{t('tracker.title')}</h1>
      <p className="mt-2 text-sm text-soft">{t('tracker.subtitle')}</p>

      <ol className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-5" data-testid="pipeline">
        {STATUSES.map((s) => (
          <li key={s} className="rounded-card bg-panel p-4 shadow-card">
            <p className="truncate text-sm font-bold text-soft">{t(`status.${s}` as DictKey)}</p>
            <p className={`mt-1 text-3xl font-extrabold tabular-nums ${counts[s] && s !== 'rejected' ? 'text-accent' : 'text-fg'}`} data-count={s}>
              {counts[s]}
            </p>
          </li>
        ))}
      </ol>

      {loaded && entries.length === 0 && (
        <div className="mt-8 rounded-card bg-panel p-6 text-soft shadow-card" data-testid="tracker-empty">
          <p className="text-sm">{t('tracker.empty')}</p>
          <Link href="/" className="mt-4 inline-block rounded-full bg-accent px-5 py-2 text-sm font-bold text-on-accent hover:bg-accent-hover">
            {t('tracker.goJobs')}
          </Link>
        </div>
      )}

      <ul className="mt-8 space-y-4" data-testid="tracker-list">
        {entries.map((e) => (
          <li key={e.job.id} className="rounded-card bg-panel p-5 shadow-card md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <a href={e.job.url || undefined} target="_blank" rel="noopener noreferrer" className="font-bold hover:text-accent">
                  {e.job.title}
                </a>
                <p className="text-sm text-soft">
                  {e.job.company} · {e.job.location}
                  {e.score !== null ? ` · ${e.score}%` : ''}
                </p>
                <p className="mt-1 text-xs text-dim">
                  {t('tracker.updated', { date: formatDate(e.updatedAt, lang) })} ·{' '}
                  {e.history.map((h) => t(`status.${h.status}` as DictKey)).join(' → ')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={e.status}
                  aria-label={t('nav.tracker')}
                  onChange={(ev) => setTracker((prev) => setStatus(prev, e.job, ev.target.value as TrackerStatus, e.score))}
                  className="rounded-full border border-line-strong/60 bg-field px-3 py-1.5 text-sm font-semibold"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {t(`status.${s}` as DictKey)}
                    </option>
                  ))}
                </select>
                <button type="button" onClick={() => setTracker((prev) => removeEntry(prev, e.job.id))} className="rounded-full px-3 py-1.5 text-sm font-semibold text-dim hover:bg-warn-bg hover:text-warn">
                  {t('tracker.remove')}
                </button>
              </div>
            </div>
            <label className="mt-3 block">
              <span className="sr-only">{t('tracker.note')}</span>
              <textarea
                value={e.note}
                onChange={(ev) => setTracker((prev) => setNote(prev, e.job.id, ev.target.value))}
                placeholder={t('tracker.notePlaceholder')}
                rows={2}
                className="w-full rounded-[14px] border border-line-strong/60 bg-field px-3 py-2 text-sm text-fg placeholder:text-dim focus:border-accent focus:outline-none"
              />
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}
