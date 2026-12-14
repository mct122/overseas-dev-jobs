'use client'
import dynamic from 'next/dynamic'
import { useMemo, useState, type FormEvent } from 'react'
import { useLang } from '@/lib/i18n'
import { fetchAnalysisMode } from '@/lib/modes'
import { scoreJob } from '@/lib/match'
import { useActiveProfile, useTracker } from '@/lib/store'
import { jobFromPaste } from '@/lib/paste'
import type { Job } from '@/lib/types'

// The detail appears only after a posting is checked, so its code is loaded
// then (starting as soon as the form is touched), not at startup.
const loadDetail = () => import('./job-detail')
const JobDetail = dynamic(() => loadDetail().then((mod) => mod.JobDetail))

export function CheckView() {
  const { t } = useLang()
  const { profile } = useActiveProfile()
  const [tracker, setTracker] = useTracker()
  const [form, setForm] = useState({ title: '', company: '', location: '', url: '', text: '' })
  const [job, setJob] = useState<Job | null>(null)
  const [missing, setMissing] = useState(false)
  const [analysisMode, setAnalysisMode] = useState<'claude' | 'demo' | null>(null)

  // The first edit fetches the detail code and the analysis mode, ready for the check.
  function prepare() {
    if (analysisMode) return
    void loadDetail()
    void fetchAnalysisMode().then(setAnalysisMode)
  }

  const match = useMemo(() => (job ? scoreJob(job, profile) : null), [job, profile])

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!form.title.trim() || !form.text.trim()) {
      setMissing(true)
      return
    }
    setMissing(false)
    prepare()
    setJob(jobFromPaste(form))
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })
  const input = 'w-full rounded-[14px] border border-line-strong/60 bg-panel px-4 py-2.5 text-fg placeholder:text-dim focus:border-accent focus:outline-none'
  const label = 'mb-1 block text-sm font-bold text-soft'

  return (
    <div className="px-6 pb-16 pt-6 md:px-10">
      <h1 className="text-3xl font-extrabold md:text-4xl">{t('check.title')}</h1>
      <p className="mt-2 max-w-3xl text-soft">{t('check.subtitle')}</p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(320px,1fr)_minmax(0,1.6fr)]">
        <form onSubmit={submit} onFocus={prepare} className="min-w-0 space-y-4 self-start rounded-card bg-panel p-5 shadow-card md:p-6" aria-label={t('check.title')}>
          <label className="block">
            <span className={label}>{t('check.jobTitle')}</span>
            <input className={input} value={form.title} onChange={set('title')} name="title" />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className={label}>{t('check.company')}</span>
              <input className={input} value={form.company} onChange={set('company')} name="company" />
            </label>
            <label className="block">
              <span className={label}>{t('check.location')}</span>
              <input className={input} value={form.location} onChange={set('location')} name="location" placeholder="Vancouver, BC" />
            </label>
          </div>
          <label className="block">
            <span className={label}>{t('check.url')}</span>
            <input className={input} value={form.url} onChange={set('url')} name="url" type="url" placeholder="https://" />
          </label>
          <label className="block">
            <span className={label}>{t('check.text')}</span>
            <textarea className={`${input} min-h-64`} value={form.text} onChange={set('text')} name="text" placeholder={t('check.textPlaceholder')} />
          </label>
          {missing && <p className="text-sm text-warn">{t('check.needText')}</p>}
          <button type="submit" className="rounded-full bg-accent px-7 py-2.5 font-bold text-on-accent hover:bg-accent-hover">
            {t('check.submit')}
          </button>
        </form>
        <div className="min-w-0 lg:sticky lg:top-6 lg:self-start">
          {job && match && (
            <JobDetail
              key={`${job.id}-${job.description.length}`}
              job={job}
              match={match}
              profile={profile}
              analysisMode={analysisMode}
              tracker={tracker}
              onTracker={setTracker}
            />
          )}
        </div>
      </div>
    </div>
  )
}
